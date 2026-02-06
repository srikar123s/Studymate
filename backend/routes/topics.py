from fastapi import APIRouter, Depends, HTTPException
from typing import List, Dict, Optional
import uuid
from app.core.database import get_db
from app.schemas.schemas import TopicCreate, Topic

router = APIRouter()

@router.post("/")
def create_topics(topics: List[Dict], db: Dict = Depends(get_db)):
    """Bulk create topics for a user/subject. `db["topics"]` is a dict keyed by topic_id."""
    created_topics: List[Dict] = []

    # Ensure collection exists and is a dict
    if "topics" not in db or not isinstance(db["topics"], dict):
        db["topics"] = {}

    for topic_data in topics:
        name = topic_data.get("name")
        subject_id = str(topic_data.get("subject_id"))
        user_id = str(topic_data.get("user_id"))

        if not name or not subject_id or not user_id:
            # Skip invalid payload entries silently; could also raise 422
            continue

        # Skip duplicates for same user+subject+name
        exists = any(
            t.get("name") == name and t.get("subject_id") == subject_id and t.get("user_id") == user_id
            for t in db["topics"].values()
        )
        if exists:
            continue

        topic_id = str(uuid.uuid4())
        new_topic = {
            "id": topic_id,
            "name": name,
            "subject_id": subject_id,
            "user_id": user_id,
            "completed": False,
        }
        # Optional difficulty from payload, default to 'medium'
        difficulty = topic_data.get("difficulty")
        if isinstance(difficulty, str) and difficulty.strip():
            new_topic["difficulty"] = difficulty.strip().lower()
        else:
            new_topic["difficulty"] = "medium"
        # Optional exam_date from payload (store as string)
        exam_date = topic_data.get("exam_date")
        if isinstance(exam_date, str) and exam_date.strip():
            new_topic["exam_date"] = exam_date.strip()
        db["topics"][topic_id] = new_topic
        created_topics.append(new_topic)

    if not created_topics:
        raise HTTPException(status_code=400, detail="All topics already exist or no topics provided.")

    return created_topics

@router.get("/subject/{subject_id}")
def get_topics_for_subject(subject_id: str, user_id: str, db: Dict = Depends(get_db)):
    if "topics" not in db or not isinstance(db["topics"], dict):
        return []
    return [
        topic
        for topic in db["topics"].values()
        if topic.get("subject_id") == str(subject_id) and topic.get("user_id") == str(user_id)
    ]

@router.put("/{topic_id}")
def update_topic(
    topic_id: str,
    updates: Dict,  # expects optional fields: name: str, completed: bool, difficulty: str, exam_date: str
    user_id: str,
    db: Dict = Depends(get_db),
):
    if "topics" not in db or not isinstance(db["topics"], dict):
        raise HTTPException(status_code=404, detail="Topic not found")

    topic = db["topics"].get(topic_id)
    if not topic or topic.get("user_id") != str(user_id):
        raise HTTPException(status_code=404, detail="Topic not found")

    # Apply allowed fields
    if "name" in updates and isinstance(updates["name"], str):
        topic["name"] = updates["name"].strip()
    if "completed" in updates:
        topic["completed"] = bool(updates["completed"])
    # Difficulty should be updatable independently of "completed"
    if "difficulty" in updates:
        val = updates["difficulty"]
        if isinstance(val, str) and val.strip().lower() in {"easy", "medium", "hard"}:
            topic["difficulty"] = val.strip().lower()
    if "exam_date" in updates:
        # Store as string or remove if falsy
        val = updates["exam_date"]
        if isinstance(val, str) and val.strip():
            topic["exam_date"] = val.strip()
        else:
            topic.pop("exam_date", None)

    db["topics"][topic_id] = topic
    return topic

@router.delete("/{topic_id}", status_code=204)
def delete_topic(topic_id: str, user_id: str, db: Dict = Depends(get_db)):
    if "topics" not in db or not isinstance(db["topics"], dict):
        raise HTTPException(status_code=404, detail="Topic not found")

    topic = db["topics"].get(topic_id)
    if topic and topic.get("user_id") == str(user_id):
        del db["topics"][topic_id]
        return
    
    raise HTTPException(status_code=404, detail="Topic not found")
