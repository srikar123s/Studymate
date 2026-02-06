import uuid
import os
import httpx
import logging
from typing import List, Dict
from datetime import datetime, timedelta
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from app.core.database import get_db

# ------------------------------------------------------
# 🧠 Setup logging
# ------------------------------------------------------
logging.basicConfig(level=logging.INFO)

router = APIRouter()

# ------------------------------------------------------
# 📦 Pydantic models
# ------------------------------------------------------
class ChatMessageBase(BaseModel):
    message: str
    user_id: str


class ChatMessage(BaseModel):
    id: str
    message: str
    response: str
    user_id: str


# ------------------------------------------------------
# 🕒 Helper functions
# ------------------------------------------------------
def _fmt_hhmm(dt: datetime) -> str:
    """Formats time as 12-hour clock."""
    try:
        return dt.strftime("%-I:%M %p")
    except Exception:
        try:
            return dt.strftime("%#I:%M %p")
        except Exception:
            return dt.strftime("%I:%M %p")


def _fmt_time_range(start_iso: str, end_iso: str) -> str:
    """Format a start/end ISO time range in the local timezone safely."""
    try:
        local_tz = datetime.now().astimezone().tzinfo
        st = datetime.fromisoformat(start_iso)
        et = datetime.fromisoformat(end_iso)

        # Normalize to local timezone (handle naive vs aware)
        if st.tzinfo is None:
            st = st.replace(tzinfo=local_tz)
        else:
            st = st.astimezone(local_tz)
        if et.tzinfo is None:
            et = et.replace(tzinfo=local_tz)
        else:
            et = et.astimezone(local_tz)

        return f"{_fmt_hhmm(st)} – {_fmt_hhmm(et)}"
    except Exception:
        return "time"


# ------------------------------------------------------
# 📚 Study Planner Logic
# ------------------------------------------------------
def _nearest_exam(db: Dict, user_id: str) -> str:
    today = datetime.now().date()
    items = []
    for s in db.get("subjects", {}).values():
        if s.get("user_id") != user_id:
            continue
        d = s.get("exam_date")
        if not d:
            continue
        try:
            dt = datetime.strptime(d, "%Y-%m-%d").date()
        except Exception:
            continue
        if dt >= today:
            items.append((s, (dt - today).days))
    if not items:
        return "You have no upcoming exams."
    subj, days = sorted(items, key=lambda x: x[1])[0]
    return f"Next exam: {subj.get('name','Subject')} in {days} day(s) on {subj.get('exam_date')}."


def _today_plan(db: Dict, user_id: str) -> str:
    # Use local timezone consistently
    local_tz = datetime.now().astimezone().tzinfo
    today = datetime.now(local_tz).date()
    t0 = datetime.combine(today, datetime.min.time(), tzinfo=local_tz)
    t1 = datetime.combine(today, datetime.max.time(), tzinfo=local_tz)
    sessions = []
    topics = db.get("topics", {})
    subjects = db.get("subjects", {})
    for s in db.get("study_sessions", {}).values():
        if s.get("user_id") != user_id:
            continue
        try:
            st = datetime.fromisoformat(s.get("start_time"))
        except Exception:
            continue
        # Normalize session start to local timezone
        if st.tzinfo is None:
            st_local = st.replace(tzinfo=local_tz)
        else:
            st_local = st.astimezone(local_tz)
        if t0 <= st_local <= t1:
            sessions.append(s)
    if not sessions:
        return "No sessions scheduled for today."
    sessions.sort(key=lambda x: x.get("start_time"))
    lines = []
    for s in sessions:
        topic = topics.get(s.get("topic_id"))
        subj = subjects.get(topic.get("subject_id")) if topic else None
        title = f"{subj.get('name','Subject') if subj else 'Subject'}: {topic.get('name','Topic') if topic else 'Topic'}"
        lines.append(f"• {_fmt_time_range(s.get('start_time'), s.get('end_time'))}: {title}")
    return "Today's plan:\n" + "\n".join(lines)


def _tomorrow_plan(db: Dict, user_id: str) -> str:
    # Use local timezone consistently
    local_tz = datetime.now().astimezone().tzinfo
    tomorrow = (datetime.now(local_tz) + timedelta(days=1)).date()
    t0 = datetime.combine(tomorrow, datetime.min.time(), tzinfo=local_tz)
    t1 = datetime.combine(tomorrow, datetime.max.time(), tzinfo=local_tz)
    sessions = []
    topics = db.get("topics", {})
    subjects = db.get("subjects", {})
    for s in db.get("study_sessions", {}).values():
        if s.get("user_id") != user_id:
            continue
        try:
            st = datetime.fromisoformat(s.get("start_time"))
        except Exception:
            continue
        # Normalize session start to local timezone
        if st.tzinfo is None:
            st_local = st.replace(tzinfo=local_tz)
        else:
            st_local = st.astimezone(local_tz)
        if t0 <= st_local <= t1:
            sessions.append(s)
    if not sessions:
        return "No sessions scheduled for tomorrow."
    sessions.sort(key=lambda x: x.get("start_time"))
    lines = []
    for s in sessions:
        topic = topics.get(s.get("topic_id"))
        subj = subjects.get(topic.get("subject_id")) if topic else None
        title = f"{subj.get('name','Subject') if subj else 'Subject'}: {topic.get('name','Topic') if topic else 'Topic'}"
        lines.append(f"• {_fmt_time_range(s.get('start_time'), s.get('end_time'))}: {title}")
    return "Tomorrow's plan:\n" + "\n".join(lines)


def _topic_progress(db: Dict, user_id: str) -> str:
    total = 0
    comp = 0
    for t in db.get("topics", {}).values():
        if t.get("user_id") != user_id:
            continue
        total += 1
        if t.get("completed"):
            comp += 1
    if total == 0:
        return "No topics yet. Add topics in Make Schedule."
    return f"Topics completed: {comp}/{total}."


# ------------------------------------------------------
# 🤖 Hugging Face Inference API Client
# ------------------------------------------------------
def _query_huggingface_model(prompt: str) -> str:
    """
    Query Hugging Face using the new router API endpoint (Nov 2025+ compatible).
    Works with Python 3.12.
    """
    import httpx, os, logging, json

    api_key = os.getenv("HUGGING_FACE_TOKEN")
    if not api_key:
        return "⚠️ Missing HUGGING_FACE_TOKEN in environment."

    # ✅ Use a free, educational-friendly model (small & supported)
    model = os.getenv("HF_MODEL", "google/flan-t5-base")

    # ✅ Correct NEW API endpoint (as per 2025 update)
    url = "https://router.huggingface.co/hf-inference"

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

    payload = {
        "model": model,
        "inputs": prompt,
        "parameters": {
            "max_new_tokens": 250,
            "temperature": 0.3,
            "return_full_text": False,
        },
    }

    try:
        with httpx.Client(timeout=60.0) as client:
            r = client.post(url, headers=headers, json=payload)
            if r.status_code != 200:
                logging.error(f"HF API error {r.status_code}: {r.text}")
                return f"API error {r.status_code}: {r.text}"

            data = r.json()
            # Extract text from both possible formats
            if isinstance(data, list) and len(data) > 0 and "generated_text" in data[0]:
                return data[0]["generated_text"].strip()
            elif isinstance(data, dict) and data.get("generated_text"):
                return data["generated_text"].strip()
            else:
                return f"⚠️ Unexpected API response: {json.dumps(data)[:500]}"
    except Exception as e:
        logging.error(f"Hugging Face API connection error: {e}")
        return f"Connection error: {e}"


# ------------------------------------------------------
# 💬 Chat Endpoint
# ------------------------------------------------------
@router.post("/", response_model=ChatMessage)
def chat_with_bot(chat_message: ChatMessageBase, db: dict = Depends(get_db)):
    """Main chatbot endpoint: handles planner logic + Hugging Face fallback."""

    text = (chat_message.message or "").strip().lower()
    reply = None

    # 1️⃣ Study planner logic first
    if "nearest exam" in text:
        reply = _nearest_exam(db, chat_message.user_id)
    elif "today" in text and "plan" in text:
        reply = _today_plan(db, chat_message.user_id)
    elif "tomorrow" in text and "plan" in text:
        reply = _tomorrow_plan(db, chat_message.user_id)
    elif "progress" in text:
        reply = _topic_progress(db, chat_message.user_id)

    # 2️⃣ Fallback → Hugging Face model
    if reply is None:
        prompt = f"You are a helpful study assistant. Question: {chat_message.message}"
        reply = _query_huggingface_model(prompt)

    # 3️⃣ Save + return
    new_message_id = str(uuid.uuid4())
    new_message = ChatMessage(
        id=new_message_id,
        message=chat_message.message,
        response=reply,
        user_id=chat_message.user_id,
    )
    db.setdefault("chat_messages", {})[new_message_id] = new_message.model_dump()
    return new_message


# ------------------------------------------------------
# 🕓 Chat history endpoint
# ------------------------------------------------------
@router.get("/{user_id}", response_model=List[ChatMessage])
def get_chat_history(user_id: str, db: dict = Depends(get_db)):
    user_messages = [
        ChatMessage(**msg)
        for msg in db.get("chat_messages", {}).values()
        if msg.get("user_id") == user_id
    ]
    return user_messages
