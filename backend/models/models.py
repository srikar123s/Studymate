import uuid
from sqlalchemy import Column, Integer, String, DateTime, Float, Boolean, Text, ForeignKey
from sqlalchemy.dialects.oracle import VARCHAR2
from sqlalchemy import Column, Integer, String, DateTime, Float, Boolean, Text, ForeignKey, TIMESTAMP
from sqlalchemy.sql import func
from sqlalchemy. orm import relationship
from sqlalchemy import Sequence
from app.core.database import Base

def generate_uuid():
    return str(uuid.uuid4())

class User(Base):
    __tablename__ = "users"

    


    id = Column(Integer, Sequence('user_id_seq'), primary_key=True)

    email = Column(String(255), unique=True, index=True)
    name = Column(String(255))
    hashed_password = Column(String(255), nullable=False)
    study_hours_per_day = Column(Integer, default=6)
    preferred_study_time = Column(String(50), default="morning")
    study_streak = Column(Integer, default=0)
    created_at = Column(TIMESTAMP(timezone=True), server_default=func.current_timestamp())

    subjects = relationship("Subject", back_populates="owner")
    study_sessions = relationship("StudySession", back_populates="user")
    chat_messages = relationship("ChatMessage", back_populates="user")


class Subject(Base):
    __tablename__ = "subjects"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    name = Column(String(255), index=True)
    color = Column(String(7), default="#3B82F6")
    difficulty = Column(String(50))
    exam_date = Column(TIMESTAMP(timezone=True), nullable=True)
    created_at = Column(TIMESTAMP(timezone=True), server_default=func.current_timestamp())
    user_id = Column(String(36), ForeignKey("users.id"))

    owner = relationship("User", back_populates="subjects")
    topics = relationship("Topic", back_populates="subject", cascade="all, delete-orphan")


class Topic(Base):
    __tablename__ = "topics"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    name = Column(String(500), index=True)
    difficulty = Column(String(50))
    estimated_hours = Column(Float)
    keywords = Column(Text)
    completed = Column(Boolean, default=False)
    completed_at = Column(TIMESTAMP(timezone=True), nullable=True)
    subject_id = Column(String(36), ForeignKey("subjects.id"))

    subject = relationship("Subject", back_populates="topics")
    study_sessions = relationship("StudySession", back_populates="topic")


class StudySession(Base):
    __tablename__ = "study_sessions"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    date = Column(TIMESTAMP(timezone=True))
    start_time = Column(String(10))
    end_time = Column(String(10))
    duration = Column(Float)
    status = Column(String(50), default="pending")
    notes = Column(Text, nullable=True)
    created_at = Column(TIMESTAMP(timezone=True), server_default=func.current_timestamp())
    user_id = Column(String(36), ForeignKey("users.id"))
    topic_id = Column(String(36), ForeignKey("topics.id"))

    user = relationship("User", back_populates="study_sessions")
    topic = relationship("Topic", back_populates="study_sessions")


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    message = Column(Text)
    response = Column(Text)
    timestamp = Column(TIMESTAMP(timezone=True), server_default=func.current_timestamp())
    user_id = Column(String(36), ForeignKey("users.id"))

    user = relationship("User", back_populates="chat_messages")
