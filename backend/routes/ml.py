from fastapi import APIRouter, UploadFile, File, HTTPException
from pydantic import BaseModel
from typing import List
import tempfile
import os
import logging

from ..utils.ocr import extract_text_from_image
from ..utils.topic_extractor import extract_topics_from_text
from ..utils.difficulty_estimator import predict_difficulty

router = APIRouter(
    prefix="/api/ml",
    tags=["ML"]
)

logging.basicConfig(level=logging.INFO)


# ----------- Schemas -----------

class TextData(BaseModel):
    text: str


class Topic(BaseModel):
    name: str
    difficulty: str


class TopicsResponse(BaseModel):
    topics: List[Topic]


# ----------- OCR Endpoint -----------

@router.post("/ocr", response_model=TextData)
async def perform_ocr(file: UploadFile = File(...)):
    """
    Accepts an uploaded IMAGE file and performs OCR.
    Returns empty text if OCR yields nothing.
    """

    if not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=400,
            detail="Only image files are supported for OCR"
        )

    suffix = os.path.splitext(file.filename)[1] or ".png"

    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp_path = tmp.name
        file.file.seek(0)
        tmp.write(file.file.read())

    try:
        logging.info(f"OCR started for file: {file.filename}")
        text = extract_text_from_image(tmp_path)
        return {"text": text or ""}
    except Exception as e:
        logging.error(f"OCR failed: {e}")
        raise HTTPException(
            status_code=500,
            detail="An error occurred during OCR processing"
        )
    finally:
        try:
            os.remove(tmp_path)
        except OSError:
            pass


# ----------- Difficulty Estimation -----------

@router.post("/estimate-difficulty", response_model=TopicsResponse)
async def estimate_difficulty_from_text(data: TextData):
    """
    Extract topics from text and estimate difficulty for each.
    """

    try:
        topic_strings = extract_topics_from_text(data.text)

        if not topic_strings:
            return {"topics": []}

        estimated_topics: List[Topic] = []

        for topic in topic_strings:
            try:
                difficulty = predict_difficulty(topic)
            except Exception as e:
                logging.warning(f"Difficulty prediction failed for '{topic}': {e}")
                difficulty = "medium"

            estimated_topics.append(
                Topic(name=topic, difficulty=difficulty)
            )

        return {"topics": estimated_topics}

    except Exception as e:
        logging.error(f"Topic extraction failed: {e}")
        raise HTTPException(
            status_code=500,
            detail="An error occurred during topic extraction"
        )
