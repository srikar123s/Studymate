from fastapi import APIRouter, UploadFile, File, HTTPException
from pydantic import BaseModel
from typing import List
import shutil
from app.utils.ocr import extract_text_from_image
from app.utils.topic_extractor import extract_topics_from_text
from app.utils.difficulty_estimator import predict_difficulty

router = APIRouter()

class TextData(BaseModel):
    text: str

class Topic(BaseModel):
    name: str
    difficulty: str

class TopicsResponse(BaseModel):
    topics: List[Topic]

@router.post("/ocr", response_model=TextData)
async def perform_ocr(file: UploadFile = File(...)):
    """
    Accepts an uploaded file (image or PDF) and performs OCR to extract raw text.
    """
    temp_file_path = f"temp_{file.filename}"
    try:
        with open(temp_file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        
        # This function should now ONLY return the extracted text string
        text = extract_text_from_image(temp_file_path)
        
        if not text:
            raise HTTPException(status_code=400, detail="Could not extract text from the file.")
            
        return {"text": text}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"An error occurred during OCR processing: {str(e)}")
    finally:
        import os
        if os.path.exists(temp_file_path):
            os.remove(temp_file_path)

@router.post("/estimate-difficulty", response_model=TopicsResponse)
async def estimate_difficulty_from_text(data: TextData):
    """
    Accepts a block of text, extracts topics from it, and estimates their difficulty.
    This single endpoint now replaces the old logic.
    """
    try:
        # This function should take raw text and return a list of topic strings
        topic_strings = extract_topics_from_text(data.text)
        
        if not topic_strings:
            raise HTTPException(status_code=400, detail="No topics could be extracted from the text.")

        # Estimate difficulty for each topic using a lightweight ML model
        estimated_topics = []
        for topic in topic_strings:
            try:
                diff = predict_difficulty(topic)  # returns 'easy' | 'medium' | 'hard'
            except Exception:
                diff = "medium"
            estimated_topics.append({"name": topic, "difficulty": diff})
        
        return {"topics": estimated_topics}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"An error occurred during topic extraction: {str(e)}")
