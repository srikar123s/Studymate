from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, EmailStr

class UserBase(BaseModel):
    email: EmailStr
    name: str

class UserCreate(BaseModel):
    email: EmailStr
    name: str
    password: str
    study_hours_per_day: Optional[int] = 6
    preferred_study_time: Optional[str] = "morning"
    
class UserLogin(BaseModel):
    email: EmailStr
    password: str

class User(UserBase):
    id: int
    study_hours_per_day: int
    preferred_study_time: str
    study_streak: int
    created_at: datetime

    class Config:
        from_attributes = True

class Token(BaseModel):
    access_token: str
    token_type: str

class TopicCreate(BaseModel):
    name: str
    difficulty: str
    estimated_hours: float
    keywords: List[str]

class Topic(TopicCreate):
    id: int
    completed: bool
    completed_at: Optional[datetime] = None
    subject_id: int

    class Config:
        from_attributes = True

class SubjectCreate(BaseModel):
    name: str
    color: str
    difficulty: str
    exam_date: datetime
    topics: List[TopicCreate]

class Subject(BaseModel):
    id: int
    name: str
    color: str
    difficulty: str
    exam_date: datetime
    user_id: int
    created_at: datetime
    topics: List[Topic] = []

    class Config:
        from_attributes = True

class ChatMessageCreate(BaseModel):
    message: str

class ChatMessage(BaseModel):
    id: int
    message: str
    response: str
    timestamp: datetime
    user_id: int

    class Config:
        from_attributes = True

class OCRResult(BaseModel):
    extracted_text: str
    parsed_topics: List[str]
