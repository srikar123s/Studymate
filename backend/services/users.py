from sqlalchemy.orm import Session
from ..models import models
from ..schemas import schemas
from ..core.security import get_password_hash

def create_user(db: Session, user: schemas.UserCreate):
    """
    Creates a new user in the database.
    
    Args:
        db (Session): The database session.
        user (schemas.UserCreate): The user data to create.
        
    Returns:
        The newly created user model object.
    """
    hashed_password = get_password_hash(user.password)
    db_user = models.User(
        name=user.name,
        email=user.email,
        hashed_password=hashed_password
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user

def get_user_by_email(db: Session, email: str):
    """
    Retrieves a user from the database by their email address.
    
    Args:
        db (Session): The database session.
        email (str): The email of the user to retrieve.
        
    Returns:
        The user model object if found, otherwise None.
    """
    return db.query(models.User).filter(models.User.email == email).first()
