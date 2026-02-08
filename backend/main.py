from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import os
from pathlib import Path

# Load environment variables
try:
    from dotenv import load_dotenv
    env_path = Path(__file__).resolve().parent / ".env"
    load_dotenv(dotenv_path=env_path, override=True)
except Exception:
    pass

# Import routers
from .routes import auth, subjects, schedule, chat, ml, topics, profile

app = FastAPI(
    title="Smart Study Planner API",
    description="AI-powered study management system",
    version="1.0.0"
)

# ---------------- CORS ----------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------- Static Files ----------------
BASE_DIR = Path(__file__).resolve().parent
static_dir = BASE_DIR / "static"
os.makedirs(static_dir, exist_ok=True)

app.mount(
    "/static",
    StaticFiles(directory=str(static_dir)),
    name="static"
)

# ---------------- Routers ----------------
app.include_router(auth.router, prefix="/api/auth", tags=["Authentication"])
app.include_router(subjects.router, prefix="/api/subjects", tags=["Subjects"])
app.include_router(schedule.router, prefix="/api/schedule", tags=["Schedule"])
app.include_router(chat.router, prefix="/api/chat", tags=["Chat"])

# IMPORTANT: ml.router already has /api/ml prefix inside ml.py
app.include_router(ml.router)

app.include_router(topics.router, prefix="/api/topics", tags=["Topics"])
app.include_router(profile.router, prefix="/api/profile", tags=["Profile"])

# ---------------- Health & Root ----------------
@app.get("/", tags=["Root"])
def read_root():
    return {"message": "Welcome to the Smart Study Planner API"}

@app.get("/health", tags=["Health Check"])
async def health():
    return {"status": "healthy"}
