import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from app.core.database import get_db

router = APIRouter()

# Pydantic models for Subject
class SubjectBase(BaseModel):
    name: str
    color: Optional[str] = "#3B82F6"
    exam_date: Optional[str] = None  # store as ISO-like string (e.g., YYYY-MM-DD)

class SubjectCreate(SubjectBase):
    user_id: str # To associate with a user

class Subject(SubjectBase):
    id: str
    user_id: str

class SubjectUpdate(BaseModel):
    name: Optional[str] = None
    color: Optional[str] = None
    exam_date: Optional[str] = None

@router.post("/", response_model=Subject)
def create_subject(subject: SubjectCreate, db: dict = Depends(get_db)):
    """
    Create a new subject for a user.
    Note: For in-memory mode, we don't enforce user existence to avoid 404 after restarts.
    """

    new_subject_id = str(uuid.uuid4())
    new_subject = Subject(id=new_subject_id, **subject.model_dump())
    
    # Ensure collection exists as dict
    if "subjects" not in db or not isinstance(db["subjects"], dict):
        db["subjects"] = {}
    db["subjects"][new_subject_id] = new_subject.model_dump()
    return new_subject

@router.get("/", response_model=List[Subject])
def get_subjects(user_id: str, db: dict = Depends(get_db)):
    """
    Get all subjects for a specific user.
    """
    user_subjects = [
        Subject(**s) for s in db["subjects"].values() if s["user_id"] == user_id
    ]
    return user_subjects

@router.get("/{subject_id}", response_model=Subject)
def get_subject(subject_id: str, db: dict = Depends(get_db)):
    """
    Get a single subject by its ID.
    """
    if subject_id not in db["subjects"]:
        raise HTTPException(status_code=404, detail="Subject not found")
    return Subject(**db["subjects"][subject_id])

@router.put("/{subject_id}", response_model=Subject)
def update_subject(subject_id: str, subject_update: SubjectUpdate, db: dict = Depends(get_db)):
    """
    Update a subject's details (partial updates allowed).
    """
    if subject_id not in db["subjects"]:
        raise HTTPException(status_code=404, detail="Subject not found")

    existing_subject = db["subjects"][subject_id]
    update_data = subject_update.model_dump(exclude_unset=True)
    
    for key, value in update_data.items():
        existing_subject[key] = value
        
    db["subjects"][subject_id] = existing_subject
    return Subject(**existing_subject)

@router.delete("/{subject_id}", response_model=dict)
def delete_subject(subject_id: str, db: dict = Depends(get_db)):
    """
    Delete a subject.
    """
    if subject_id not in db["subjects"]:
        raise HTTPException(status_code=404, detail="Subject not found")
        
    # Also delete related topics
    topics_to_delete = [
        topic_id for topic_id, topic in db["topics"].items() if topic["subject_id"] == subject_id
    ]
    for topic_id in topics_to_delete:
        del db["topics"][topic_id]

    del db["subjects"][subject_id]
    return {"message": "Subject and related topics deleted successfully"}
