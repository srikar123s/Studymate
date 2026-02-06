from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import os
from pathlib import Path
try:
    # Load environment variables from backend/.env explicitly
    from dotenv import load_dotenv
    env_path = Path(__file__).resolve().parent / ".env"
    load_dotenv(dotenv_path=env_path, override=True)
except Exception:
    pass

# ✅ Import from correct folders
from app.routes import auth, subjects, schedule, chat, ml, topics, profile

app = FastAPI(
    title="Smart Study Planner API",
    description="AI-powered study management system",
    version="1.0.0"
)

# CORS middleware configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Create static directory for file uploads
uploads_dir = "app/static/uploads"
os.makedirs(uploads_dir, exist_ok=True)
app.mount("/static", StaticFiles(directory="app/static"), name="static")

# Include API routers
app.include_router(auth.router, prefix="/api/auth", tags=["Authentication"])
app.include_router(subjects.router, prefix="/api/subjects", tags=["Subjects"])
app.include_router(schedule.router, prefix="/api/schedule", tags=["Schedule"])
app.include_router(chat.router, prefix="/api/chat", tags=["Chat"])
app.include_router(ml.router, prefix="/api/ml", tags=["Machine Learning"])
app.include_router(topics.router, prefix="/api/topics", tags=["Topics"])
app.include_router(profile.router, prefix="/api/profile", tags=["Profile"])

@app.get("/", tags=["Root"])
def read_root():
    return {"message": "Welcome to the Smart Study Planner API"}

@app.get("/health", tags=["Health Check"])
async def health():
    return {"status": "healthy"}
