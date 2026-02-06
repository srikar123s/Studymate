import uuid
from app.core.security import get_password_hash

def get_user_by_email(db: dict, email: str):
    for user_id, user in db["users"].items():
        if user["email"] == email:
            return user
    return None

def create_user(db: dict, user: dict):
    hashed_password = get_password_hash(user["password"])
    
    new_user_id = str(uuid.uuid4())
    db_user = {
        "id": new_user_id,
        "email": user["email"],
        "name": user["name"],
        "hashed_password": hashed_password,
        "study_hours_per_day": user.get("study_hours_per_day", 6),
        "preferred_study_time": user.get("preferred_study_time", "morning"),
        "study_streak": 0
    }
    
    db["users"][new_user_id] = db_user
    return db_user
