import uuid
from typing import List, Optional, Dict
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from app.core.database import get_db
from datetime import datetime, timedelta

router = APIRouter()

# Pydantic models for StudySession
class StudySessionBase(BaseModel):
    topic_id: str
    user_id: str
    # date: str # Using strings for dates for simplicity
    start_time: str
    end_time: str
    duration: float
    status: Optional[str] = "pending"
    notes: Optional[str] = None

class StudySessionCreate(StudySessionBase):
    pass

class StudySession(StudySessionBase):
    id: str


def _effort_days_by_difficulty(diff: Optional[str]) -> int:
    d = (diff or "medium").lower()
    if d == "easy":
        return 1
    if d == "hard":
        return 3
    return 2

def _recompute_topic_completion_for_session(session: Dict, db: dict):
    """Recompute the topic.completed flag based on number of completed study sessions.

    Only counts non-revision, non-exam sessions towards completion.
    """
    topic_id = session.get("topic_id")
    user_id = session.get("user_id")
    if not topic_id or topic_id not in db.get("topics", {}):
        return
    topic = db["topics"][topic_id]
    # Required sessions based on difficulty
    required = _effort_days_by_difficulty(topic.get("difficulty"))
    # Count completed, non-revision/exam sessions for this topic & user
    done = 0
    for s in db.get("study_sessions", {}).values():
        if (
            s.get("user_id") == user_id
            and s.get("topic_id") == topic_id
            and s.get("status") == "completed"
            and s.get("notes") not in ("revision", "exam")
        ):
            done += 1
    topic["completed"] = done >= required
    db["topics"][topic_id] = topic

@router.post("/", response_model=StudySession)
def create_study_session(session: StudySessionCreate, db: dict = Depends(get_db)):
    """
    Create a new study session.
    """
    if session.user_id not in db["users"]:
        raise HTTPException(status_code=404, detail="User not found")
    if session.topic_id not in db["topics"]:
        # In a real app, you'd also check if the topic belongs to the user's subject
        raise HTTPException(status_code=404, detail="Topic not found")

    new_session_id = str(uuid.uuid4())
    new_session = StudySession(id=new_session_id, **session.model_dump())
    
    db["study_sessions"][new_session_id] = new_session.model_dump()
    return new_session

@router.get("/", response_model=List[StudySession])
def get_study_sessions(user_id: str, db: dict = Depends(get_db)):
    """
    Get all study sessions for a specific user.
    """
    user_sessions = [
        StudySession(**s) for s in db["study_sessions"].values() if s["user_id"] == user_id
    ]
    return user_sessions

class GenerateRequest(BaseModel):
    user_id: str
    start_hour: Optional[int] = None  # if None, use profile or default
    session_minutes: Optional[int] = None  # if None, use profile or default
    skip_weekends: Optional[bool] = None
    max_sessions_per_day: Optional[int] = None

@router.post("/generate", response_model=Dict[str, int])
def generate_schedule(payload: GenerateRequest, db: dict = Depends(get_db)):
    """
    Generate a smart study schedule honoring difficulty, days to exam, and daily capacity.

    Rules implemented:
    - Difficulty effort (days-per-topic): easy=1, medium=2, hard=3 (a topic needs this many study-days).
    - Prioritize subjects by nearest exam date.
    - Within a subject, prioritize easier topics first (easy -> medium -> hard).
    - Daily capacity auto-scales: few subjects/more days -> 1 slot/day; many subjects/less days -> up to 3 slots/day.
    - Try to mix subjects per day (do not put all slots from the same subject) unless an exam is very near.
    - Ensure each topic is scheduled only on days before or on its subject's exam date.
    - On exam day: place revision only (no other subjects/topics scheduled that day).
    - Clears existing sessions for the user before generation.

    Returns {"created": <count>}.
    """
    user_id = payload.user_id
    if not user_id:
        raise HTTPException(status_code=400, detail="user_id required")

    # Ensure required collections exist
    if "subjects" not in db or not isinstance(db["subjects"], dict):
        db["subjects"] = {}
    if "topics" not in db or not isinstance(db["topics"], dict):
        db["topics"] = {}
    if "study_sessions" not in db or not isinstance(db["study_sessions"], dict):
        db["study_sessions"] = {}

    # Clear existing sessions for this user to regenerate cleanly
    to_delete = [sid for sid, s in db["study_sessions"].items() if s.get("user_id") == user_id]
    for sid in to_delete:
        del db["study_sessions"][sid]

    today = datetime.now().date()
    created = 0

    # Load user preferences to fill defaults if not provided
    user = db.get("users", {}).get(user_id)
    prefs = (user or {}).get("preferences", {}) if user else {}
    start_hour = payload.start_hour if payload.start_hour is not None else int(prefs.get("start_hour", 18))
    session_minutes = payload.session_minutes if payload.session_minutes is not None else int(prefs.get("session_minutes", 60))
    skip_weekends = bool(payload.skip_weekends) if payload.skip_weekends is not None else bool(prefs.get("skip_weekends", False))
    pref_max_per_day = payload.max_sessions_per_day if payload.max_sessions_per_day is not None else prefs.get("max_sessions_per_day")

    # Collect valid subjects with future exam dates
    all_subjects = [s for s in db["subjects"].values() if s.get("user_id") == user_id]
    subjects: List[Dict] = []
    for s in all_subjects:
        date_str = s.get("exam_date")
        if not date_str:
            continue
        try:
            ed = datetime.strptime(date_str, "%Y-%m-%d").date()
        except ValueError:
            continue
        if ed < today:
            continue
        s_copy = dict(s)
        s_copy["_exam_date_obj"] = ed
        s_copy["_days_left"] = (ed - today).days
        subjects.append(s_copy)

    if not subjects:
        return {"created": 0}

    # Gather incomplete topics for these subjects and build tasks with required study-days by difficulty
    def effort_days(diff: str) -> int:
        d = (diff or "medium").lower()
        if d == "easy":
            return 1
        if d == "hard":
            return 3
        return 2  # medium

    subj_by_id = {s["id"]: s for s in subjects}
    tasks: List[Dict] = []
    for t in db["topics"].values():
        if t.get("user_id") != user_id:
            continue
        sid = t.get("subject_id")
        if sid not in subj_by_id:
            continue
        if t.get("completed", False):
            continue
        s = subj_by_id[sid]
        tasks.append({
            "topic": t,
            "subject": s,
            "remaining": effort_days(t.get("difficulty")),
        })

    if not tasks:
        return {"created": 0}

    # Scheduling horizon: from today to the farthest exam date (inclusive)
    last_day = max(s["_exam_date_obj"] for s in subjects)
    horizon_days = (last_day - today).days + 1

    # Total required slots (study-days) and density to auto-pick daily capacity
    total_required = sum(task["remaining"] for task in tasks)
    density = total_required / max(1, horizon_days)
    if density <= 1.2:
        max_per_day = 1
    elif density <= 2.2:
        max_per_day = 2
    else:
        max_per_day = 3

    # Apply user preference cap if provided
    try:
        if pref_max_per_day is not None:
            max_per_day = max(1, min(int(pref_max_per_day), max_per_day))
    except Exception:
        pass

    # Reserve a revision slot on the day BEFORE the exam; and mark that day as exclusive for that subject
    # Additionally, mark the EXAM day itself to place an informational "exam" event and skip regular study.
    revision_by_day: Dict[datetime.date, List[Dict]] = {}
    exclusive_by_day: Dict[datetime.date, List[Dict]] = {}
    exam_by_day: Dict[datetime.date, List[Dict]] = {}
    for s in subjects:
        exam_day = s["_exam_date_obj"]
        if exam_day >= today:
            exam_by_day.setdefault(exam_day, []).append(s)
        prev_day = exam_day - timedelta(days=1)
        # If skipping weekends, move revision day backwards to previous weekday
        if skip_weekends:
            while prev_day.weekday() >= 5:  # 5=Sat, 6=Sun
                prev_day = prev_day - timedelta(days=1)
        if prev_day >= today:
            revision_by_day.setdefault(prev_day, []).append(s)
            exclusive_by_day.setdefault(prev_day, []).append(s)

    # Build a quick lookup: subject -> prev_day (day before exam), used to hold back one slot for that day
    prev_day_by_subject: Dict[str, datetime.date] = {}
    for day, subject_list in exclusive_by_day.items():
        for s in subject_list:
            prev_day_by_subject[s["id"]] = day

    # Helper: ordering
    diff_rank = {"easy": 0, "medium": 1, "hard": 2}
    def task_priority(task: Dict, day: datetime.date):
        # Lower values = higher priority
        subj = task["subject"]
        days_to_exam = (subj["_exam_date_obj"] - day).days
        diff = (task["topic"].get("difficulty") or "medium").lower()
        return (
            days_to_exam,                      # sooner exam first
            diff_rank.get(diff, 1),            # easy -> medium -> hard
            task["topic"].get("name", "")   # tie-breaker
        )

    # Assign sessions day-by-day
    for d in range(horizon_days):
        day_date = today + timedelta(days=d)
        slots_used = 0
        used_subjects_today = set()
        used_topics_today = set()

        # 1) If today is an exam day, place an informational exam event and skip other scheduling
        if day_date in exam_by_day:
            exam_subjects = sorted(exam_by_day[day_date], key=lambda s: s["_exam_date_obj"])
            for subj in exam_subjects:
                if slots_used >= max_per_day:
                    break
                subj_topics_all = [t for t in db["topics"].values() if t.get("user_id") == user_id and t.get("subject_id") == subj["id"]]
                if not subj_topics_all:
                    continue
                anchor = sorted(subj_topics_all, key=lambda t: (diff_rank.get((t.get("difficulty") or "medium").lower(), 1), t.get("name", "")))[0]

                start_dt = datetime.combine(day_date, datetime.min.time()).replace(
                    hour=start_hour, minute=0, second=0, microsecond=0
                ) + timedelta(minutes=session_minutes * slots_used)
                end_dt = start_dt + timedelta(minutes=session_minutes)

                session_id = str(uuid.uuid4())
                new_session = {
                    "id": session_id,
                    "topic_id": anchor.get("id"),
                    "user_id": user_id,
                    "start_time": start_dt.isoformat(),
                    "end_time": end_dt.isoformat(),
                    "duration": float(payload.session_minutes),
                    "status": "pending",
                    "notes": "exam",
                }
                db["study_sessions"][session_id] = new_session
                created += 1
                slots_used += 1
            # Skip any regular study on exam day
            continue

        # 2) Place reserved revision session(s) on the day BEFORE exam (at most max_per_day)
        if day_date in revision_by_day:
            # Sort by nearest exam first for multiple subjects on same day
            rev_subjects = sorted(revision_by_day[day_date], key=lambda s: s["_exam_date_obj"])
            for subj in rev_subjects:
                if slots_used >= max_per_day:
                    break
                # Pick any topic from this subject to anchor the calendar title; prefer easiest
                subj_topics_all = [t for t in db["topics"].values() if t.get("user_id") == user_id and t.get("subject_id") == subj["id"]]
                if not subj_topics_all:
                    continue
                # Prefer easy/medium/hard order for anchor
                anchor = sorted(subj_topics_all, key=lambda t: (diff_rank.get((t.get("difficulty") or "medium").lower(), 1), t.get("name", "")))[0]

                start_dt = datetime.combine(day_date, datetime.min.time()).replace(
                    hour=start_hour, minute=0, second=0, microsecond=0
                ) + timedelta(minutes=session_minutes * slots_used)
                end_dt = start_dt + timedelta(minutes=session_minutes)

                session_id = str(uuid.uuid4())
                new_session = {
                    "id": session_id,
                    "topic_id": anchor.get("id"),
                    "user_id": user_id,
                    "start_time": start_dt.isoformat(),
                    "end_time": end_dt.isoformat(),
                    "duration": float(payload.session_minutes),
                    "status": "pending",
                    "notes": "revision",
                }
                db["study_sessions"][session_id] = new_session
                created += 1
                used_subjects_today.add(subj["id"])
                slots_used += 1
            # Skip any regular study on the day-before: revision-only day
            continue

        # 2) Optionally reserve a buffer slot periodically (light-to-medium load only)
        # Skip scheduling on weekends entirely if preference specified
        if skip_weekends and day_date.weekday() >= 5:
            continue

        buffer_reserved = False
        if max_per_day >= 2 and density <= 2.2 and (d % 4 == 3):
            # leave last slot empty as buffer
            buffer_reserved = True

        # 3) Fill remaining slots with actual study tasks
        # If the day is the day before an exam, restrict tasks to that/those subject(s)
        allowed_subject_ids = None
        if day_date in exclusive_by_day:
            allowed_subject_ids = {s["id"] for s in exclusive_by_day[day_date]}

        # Compute subject-level remaining (sum across that subject's topics)
        subject_remaining_counts: Dict[str, int] = {}
        for t in tasks:
            if t["remaining"] > 0:
                sid = t["subject"]["id"]
                subject_remaining_counts[sid] = subject_remaining_counts.get(sid, 0) + t["remaining"]

        while slots_used < max_per_day - (1 if buffer_reserved else 0):
            # Candidates that can still be placed on this day
            candidates = [
                task for task in tasks
                if task["remaining"] > 0
                and task["subject"]["_exam_date_obj"] >= day_date
                and (allowed_subject_ids is None or task["subject"]["id"] in allowed_subject_ids)
            ]
            if not candidates:
                break

            # Sort by priority
            candidates.sort(key=lambda task: task_priority(task, day_date))

            # Try to pick a candidate from a subject not yet used today for better mix
            chosen = None
            for c in candidates:
                sid = c["subject"]["id"]
                tid = c["topic"]["id"]
                if sid not in used_subjects_today and tid not in used_topics_today:
                    chosen = c
                    break
            # If none available, pick the top candidate (urgency override)
            if chosen is None:
                chosen = candidates[0]

            topic = chosen["topic"]
            sid = chosen["subject"]["id"]

            start_dt = datetime.combine(day_date, datetime.min.time()).replace(
                hour=start_hour, minute=0, second=0, microsecond=0
            ) + timedelta(minutes=session_minutes * slots_used)
            end_dt = start_dt + timedelta(minutes=session_minutes)

            session_id = str(uuid.uuid4())
            new_session = {
                "id": session_id,
                "topic_id": topic.get("id"),
                "user_id": user_id,
                "start_time": start_dt.isoformat(),
                "end_time": end_dt.isoformat(),
                "duration": float(payload.session_minutes),
                "status": "pending",
                "notes": None,
            }
            db["study_sessions"][session_id] = new_session
            created += 1

            # Update trackers
            chosen["remaining"] -= 1
            used_subjects_today.add(sid)
            used_topics_today.add(topic.get("id"))
            slots_used += 1

            # If exam is extremely near (<=1 day), allow same subject to use multiple slots today
            # by clearing the subject constraint (but still avoid same topic twice per day)
            if (chosen["subject"]["_exam_date_obj"] - day_date).days <= 1:
                used_subjects_today.discard(sid)

        # Remove fully scheduled tasks to speed up (optional)
        # tasks = [t for t in tasks if t["remaining"] > 0]

    return {"created": created}

@router.put("/{session_id}", response_model=StudySession)
def update_study_session(session_id: str, session_update: StudySessionBase, db: dict = Depends(get_db)):
    """
    Update a study session's details.
    """
    if session_id not in db["study_sessions"]:
        raise HTTPException(status_code=404, detail="Study session not found")

    existing_session = db["study_sessions"][session_id]
    update_data = session_update.model_dump(exclude_unset=True)
    
    for key, value in update_data.items():
        existing_session[key] = value
        
    db["study_sessions"][session_id] = existing_session
    # Recompute topic completion when status changes
    _recompute_topic_completion_for_session(existing_session, db)
    return StudySession(**existing_session)


class StudySessionStatusUpdate(BaseModel):
    status: Optional[str] = None
    notes: Optional[str] = None

@router.patch("/{session_id}", response_model=StudySession)
def patch_study_session(session_id: str, update: StudySessionStatusUpdate, db: dict = Depends(get_db)):
    """
    Partially update a study session (e.g., mark completed). Also updates the owning topic's
    completed flag when thresholds are met based on difficulty.
    """
    if session_id not in db["study_sessions"]:
        raise HTTPException(status_code=404, detail="Study session not found")

    existing_session = db["study_sessions"][session_id]
    upd = update.model_dump(exclude_unset=True)
    for k, v in upd.items():
        if v is not None:
            existing_session[k] = v

    db["study_sessions"][session_id] = existing_session
    _recompute_topic_completion_for_session(existing_session, db)
    return StudySession(**existing_session)

@router.delete("/{session_id}", response_model=dict)
def delete_study_session(session_id: str, db: dict = Depends(get_db)):
    """
    Delete a study session.
    """
    if session_id not in db["study_sessions"]:
        raise HTTPException(status_code=404, detail="Study session not found")
        
    del db["study_sessions"][session_id]
    return {"message": "Study session deleted successfully"}
