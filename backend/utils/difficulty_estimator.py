"""
Topic Difficulty Estimator utility

This module exposes a predict_difficulty(topic: str) -> str function for internal usage
by the /api/ml endpoints. It also includes a tiny FastAPI app for standalone testing,
but in the main project the function is consumed by app.routes.ml.
"""

from pathlib import Path
from fastapi import FastAPI, Query
import joblib

# Standalone test app (not mounted into main API)
app = FastAPI(title="Topic Difficulty Estimator")

# Resolve model paths relative to this file for portability
_BASE = Path(__file__).resolve().parent
_MODEL_PATH = _BASE / "difficulty_model.pkl"
_VECTORIZER_PATH = _BASE / "vectorizer.pkl"

# Lazy-loaded globals
_MODEL = None
_VECTORIZER = None


def _ensure_loaded():
    global _MODEL, _VECTORIZER
    if _MODEL is not None and _VECTORIZER is not None:
        return
    _MODEL = joblib.load(str(_MODEL_PATH))
    _VECTORIZER = joblib.load(str(_VECTORIZER_PATH))


def predict_difficulty(topic: str) -> str:
    """Return difficulty label ('easy' | 'medium' | 'hard') for a given topic string."""
    if not topic or not str(topic).strip():
        return "medium"
    _ensure_loaded()
    X_new = _VECTORIZER.transform([str(topic)])
    pred = _MODEL.predict(X_new)[0]
    return str(pred).lower()


# Standalone test endpoints (only active if running this module separately)
@app.get("/")
def home():
    return {"message": "Welcome to the Topic Difficulty Estimator API"}


@app.get("/predict_difficulty")
def predict_difficulty_endpoint(topic: str = Query(..., description="Enter a topic name")):
    label = predict_difficulty(topic)
    return {"topic": topic, "predicted_difficulty": label}
