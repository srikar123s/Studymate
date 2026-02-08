import logging
import numpy as np
from pathlib import Path
from PIL import Image, ImageEnhance
import easyocr
import pytesseract

# WINDOWS ONLY – uncomment if needed
# pytesseract.pytesseract.tesseract_cmd = r"C:\Program Files\Tesseract-OCR\tesseract.exe"

# Initialize EasyOCR ONCE
reader = easyocr.Reader(['en'], gpu=False)

logging.basicConfig(level=logging.INFO)


# ---------------- IMAGE PREPROCESSING ----------------
def preprocess_image(image_path: str):
    """
    Preprocess image to improve OCR accuracy.
    THIS IS THE MOST IMPORTANT PART.
    """
    img = Image.open(image_path)

    # Convert to grayscale
    img = img.convert("L")

    # Upscale (helps screenshots a LOT)
    img = img.resize((img.width * 2, img.height * 2))

    # Increase contrast
    enhancer = ImageEnhance.Contrast(img)
    img = enhancer.enhance(2.0)

    return np.array(img)


# ---------------- OCR CORE ----------------
def extract_text_from_image(image_path: str) -> str:
    """
    Extract text using EasyOCR first, then Tesseract fallback.
    """

    # -------- EasyOCR --------
    try:
        img = preprocess_image(image_path)
        result = reader.readtext(
            img,
            detail=0,
            paragraph=True
        )
        text = "\n".join(result).strip()
        if text:
            logging.info("EasyOCR success")
            return text
    except Exception as e:
        logging.error(f"EasyOCR failed: {e}")

    # -------- Tesseract fallback --------
    try:
        img = Image.open(image_path).convert("L")
        text = pytesseract.image_to_string(
            img,
            lang="eng",
            config="--psm 6"
        ).strip()
        if text:
            logging.info("Tesseract success")
            return text
    except Exception as e:
        logging.error(f"Tesseract failed: {e}")

    return ""
