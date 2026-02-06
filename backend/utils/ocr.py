import re
import easyocr
import logging

# Initialize the OCR reader. This is done once when the module is loaded.
# It's a good practice to avoid reloading the model on every request.
try:
    reader = easyocr.Reader(['en'], gpu=False) 
except Exception as e:
    logging.error(f"Failed to initialize EasyOCR reader: {e}")
    reader = None # Set reader to None if initialization fails

def clean_ocr_text(raw_text: str) -> list[str]:
    """
    Cleans the raw text extracted by OCR by removing unwanted lines,
    extra whitespace, and page numbers.
    """
    text = raw_text.replace('\r', '\n')
    text = re.sub(r'\n{2,}', '\n', text)
    lines = [line.strip() for line in text.splitlines()]
    
    cleaned_lines = []
    for line in lines:
        if not line:
            continue
        # Remove lines that are just page numbers or short identifiers
        if re.match(r'^(page|pg|p)\s*\d+$', line.lower()):
            continue
        if re.match(r'^\d{1,3}$', line):
            continue
        if len(line) <= 2:
            continue
        cleaned_lines.append(line)
        
    return cleaned_lines

def parse_topics_from_lines(lines: list[str]) -> list[str]:
    """
    Parses a list of cleaned text lines to identify and extract potential topics.
    It removes numbering, bullet points, and other non-essential text.
    """
    topics = []
    for line in lines:
        # Remove common prefixes like "Chapter 1:", "Unit A.", etc.
        line = re.sub(r'^[\dIVXLC]+\s*[\.\)\-:]+\s*', '', line, flags=re.IGNORECASE)
        line = re.sub(r'^(chapter|unit|section)\s*[\d\w]*\s*[:\-\.]*\s*', '', line, flags=re.IGNORECASE)
        # Remove bullet points
        line = re.sub(r'^[\u2022\-\*\•\·\–\—\•\◦\▪\▫\•\▪]\s*', '', line)
        
        # Clean up any remaining non-alphanumeric characters at the start
        line = line.lstrip(' .:-')

        # Remove page number references at the end
        line = re.sub(r'\s+\d+$', '', line)
        
        # Final cleanup for extra spaces
        line = re.sub(r'\s{2,}', ' ', line).strip()

        if 3 < len(line) <= 120:
            topics.append(line)

    # Deduplicate the list while preserving order
    seen = set()
    deduped_topics = []
    for t in topics:
        if t.lower() not in seen:
            seen.add(t.lower())
            deduped_topics.append(t)
            
    return deduped_topics

def extract_text_from_image(image_path: str) -> str:
    """
    Extracts raw text from an image file using EasyOCR.
    
    Args:
        image_path: The file path to the image.

    Returns:
        A single string containing all the extracted text, or an empty string on error.
    """
    if not reader:
        logging.error("EasyOCR reader is not initialized. Cannot process image.")
        return ""
        
    logging.info(f"Starting OCR process for: {image_path}")
    try:
        # The `detail=0` parameter returns a list of strings (per line/region).
        # Use paragraph=False to preserve more granular line breaks.
        result = reader.readtext(image_path, detail=0, paragraph=False)
        
        # Join with newlines so downstream topic extractor can split properly
        full_text = "\n".join(result)
        logging.info(f"Successfully extracted text. Length: {len(full_text)}")
        
        return full_text
    except Exception as e:
        logging.error(f"An error occurred during OCR: {e}")
        return ""

