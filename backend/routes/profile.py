from typing import Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from app.core.database import get_db

router = APIRouter()


class Preferences(BaseModel):
    weekly_goal_hours: int = Field(default=10, ge=0, le=200)
    start_hour: int = Field(default=18, ge=0, le=23)
    session_minutes: int = Field(default=60, ge=15, le=300)
    max_sessions_per_day: int = Field(default=2, ge=1, le=6)
    skip_weekends: bool = Field(default=False)


class Profile(BaseModel):
    user_id: str
    email: Optional[str] = None
    name: Optional[str] = None
    preferences: Preferences = Field(default_factory=Preferences)


class ProfileUpdate(BaseModel):
    email: Optional[str] = None
    name: Optional[str] = None
    preferences: Optional[Preferences] = None


def _get_user(db: Dict[str, Any], user_id: str) -> Optional[Dict[str, Any]]:
    users = db.get("users", {})
    return users.get(user_id)


def _ensure_user_prefs(user: Dict[str, Any]) -> Preferences:
    prefs = user.get("preferences") or {}
    # Fill defaults if missing
    merged = Preferences(**{
        "weekly_goal_hours": prefs.get("weekly_goal_hours", 10),
        "start_hour": prefs.get("start_hour", 18),
        "session_minutes": prefs.get("session_minutes", 60),
        "max_sessions_per_day": prefs.get("max_sessions_per_day", 2),
        "skip_weekends": prefs.get("skip_weekends", False),
    })
    return merged


@router.get("/{user_id}", response_model=Profile)
def get_profile(user_id: str, db: Dict[str, Any] = Depends(get_db)):
    user = _get_user(db, user_id)
    if not user:
        # Return a default profile without persisting (in-memory DB may be empty after restart)
        return Profile(user_id=user_id, email=None, name=None, preferences=Preferences())
    prefs = _ensure_user_prefs(user)
    return Profile(
        user_id=user.get("id") or user_id,
        email=user.get("email"),
        name=user.get("name"),
        preferences=prefs,
    )


@router.put("/{user_id}", response_model=Profile)
def update_profile(user_id: str, update: ProfileUpdate, db: Dict[str, Any] = Depends(get_db)):
    users = db.get("users", {})
    if user_id not in users:
        # Upsert minimal user if missing (common after restart with in-memory DB)
        users[user_id] = {"id": user_id}
    user = users[user_id]

    data = update.model_dump(exclude_unset=True)
    if "email" in data and data["email"]:
        user["email"] = data["email"]
    if "name" in data and data["name"] is not None:
        user["name"] = data["name"]
    if "preferences" in data and data["preferences"] is not None:
        # Merge with existing preferences, applying defaults and validation via Preferences model
        current = _ensure_user_prefs(user).model_dump()
        incoming = data["preferences"] if isinstance(data["preferences"], dict) else data["preferences"].model_dump()
        merged = {**current, **incoming}
        user["preferences"] = Preferences(**merged).model_dump()

    users[user_id] = user
    db["users"] = users

    # Return updated profile
    return get_profile(user_id, db)
