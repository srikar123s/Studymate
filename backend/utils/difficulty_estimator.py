"""
Topic Difficulty Estimator utility

Exposes:
    predict_difficulty(topic: str) -> str
"""

from pathlib import Path
import joblib

# Resolve paths relative to this file
BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR.parent / "difficulty_model.pkl"
VECTORIZER_PATH = BASE_DIR / "vectorizer.pkl"

_MODEL = None
_VECTORIZER = None


def _ensure_loaded():
    """Load model and vectorizer once (lazy loading)."""
    global _MODEL, _VECTORIZER

    if _MODEL is not None and _VECTORIZER is not None:
        return

    if not MODEL_PATH.exists():
        raise RuntimeError(f"Difficulty model not found at: {MODEL_PATH}")

    if not VECTORIZER_PATH.exists():
        raise RuntimeError(f"Vectorizer not found at: {VECTORIZER_PATH}")

    _MODEL = joblib.load(MODEL_PATH)
    _VECTORIZER = joblib.load(VECTORIZER_PATH)


def predict_difficulty(topic: str) -> str:
    """
    Predict difficulty level for a topic.

    Returns:
        "easy" | "medium" | "hard"
    """
    if not topic or not str(topic).strip():
        return "medium"

    _ensure_loaded()

    X = _VECTORIZER.transform([str(topic)])
    prediction = _MODEL.predict(X)[0]

    return str(prediction).lower()
