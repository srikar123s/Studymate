import re

def extract_topics_from_text(text: str) -> list[str]:
    """
    Extract potential topics from OCR text.
    Strategy:
      1) Normalize common separators (em/en dash, hyphen, bullets) to line breaks
      2) Split into lines, clean numbering/bullets
      3) Further split long lines on commas/semicolons/hyphens when they look like lists
      4) Filter by reasonable length and dedupe while preserving order
    """
    if not text:
        return []

    # Normalize separators to help create individual topics
    normalized = text
    # Replace em dash/en dash/bullets surrounded by spaces with newlines
    normalized = re.sub(r"\s*[\u2014\u2013\-]\s+", "\n", normalized)
    # Normalize Windows/Mac newlines
    normalized = normalized.replace("\r\n", "\n").replace("\r", "\n")

    raw_lines = [ln.strip() for ln in normalized.split("\n")]
    cleaned_lines: list[str] = []

    for line in raw_lines:
        if not line:
            continue
        # Remove leading numbering/bullets like "1.", "a)", "•"
        line = re.sub(r"^([0-9]+|[a-zA-Z])[\.)]\s*|^[\u2022\*\-\u2013\u2014]\s*", "", line)
        # Drop page numbers and very short fragments
        if re.fullmatch(r"\d{1,3}", line):
            continue
        if len(line) <= 2:
            continue
        cleaned_lines.append(line)

    def split_listy_segments(s: str) -> list[str]:
        # If the line contains many commas or semicolons, split into smaller topics
        if s.count(",") >= 1 or s.count(";") >= 1:
            parts = re.split(r",\s*|;\s*", s)
        else:
            # Otherwise attempt light split on hyphen only when surrounded by spaces (avoid hyphenated words)
            parts = re.split(r"\s-\s", s)
        return [p.strip(" .:") for p in parts if len(p.strip(" .:")) > 2]

    topics: list[str] = []
    for line in cleaned_lines:
        # If line is long, try breaking into sub-parts
        parts = split_listy_segments(line) if len(line) > 50 else [line]
        for p in parts:
            # Remove residual "Chapter/Unit/Section" prefixes
            p = re.sub(r"^(chapter|unit|section)\s*[\dw]*\s*[:\-\.]*\s*", "", p, flags=re.IGNORECASE)
            # Filter to reasonable topic length
            if 3 < len(p) <= 100 and p.lower() not in {"contents", "index", "introduction", "conclusion", "references"}:
                topics.append(p)

    # Dedupe while preserving order (case-insensitive)
    seen = set()
    ordered: list[str] = []
    for t in topics:
        key = t.strip().lower()
        if key and key not in seen:
            seen.add(key)
            ordered.append(t.strip())

    return ordered
