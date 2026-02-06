import uuid
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from app.core.database import get_db

router = APIRouter()

# Pydantic models for request bodies
class UserSignup(BaseModel):
    email: str
    name: str
    password: str

class UserLogin(BaseModel):
    email: str
    password: str

@router.post("/signup")
def signup(user: UserSignup, db: dict = Depends(get_db)):
    users = db.setdefault("users", {})
    # Check if email already exists by iterating through the in-memory user dictionary
    for _, existing_user in users.items():
        if not isinstance(existing_user, dict):
            continue
        if existing_user.get("email") == user.email:
            raise HTTPException(status_code=400, detail="Email already exists")

    # Create a new user as a dictionary
    new_user_id = str(uuid.uuid4())
    new_user = {
        "id": new_user_id,
        "email": user.email,
        "name": user.name,
        "hashed_password": user.password  # Storing password in plain text as requested
    }
    # Add the new user to the in-memory database
    users[new_user_id] = new_user

    return {"message": "Signup successful", "user_id": new_user_id}


from app.core.security import create_access_token, verify_password

# ... existing code ...

@router.post("/login")
def login(user: UserLogin, db: dict = Depends(get_db)):
    db_user = None
    users = db.get("users", {})
    # Find the user in the in-memory database
    for _, existing_user in users.items():
        if not isinstance(existing_user, dict):
            continue
        if existing_user.get("email") == user.email:
            db_user = existing_user
            break
            
    # Check if user exists and if the password matches
    if not db_user or not verify_password(user.password, db_user["hashed_password"]):
        raise HTTPException(status_code=400, detail="Invalid email or password")

    access_token = create_access_token(data={"sub": db_user["email"]})
    return {"access_token": access_token, "token_type": "bearer", "user_id": db_user["id"]}
