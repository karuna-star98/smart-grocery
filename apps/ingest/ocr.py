"""OCR front-end. Uses Tesseract when installed; otherwise falls back to a demo stub."""
from __future__ import annotations
import io

STUB_LINES = ["Amul Milk 1L 64.00", "Tomato 1kg 32.00", "Parle-G 1 pack 10.00"]


def extract_lines(data: bytes, content_type: str) -> tuple[list[str], str]:
    """Returns (lines, engine). engine is 'tesseract' or 'stub'."""
    if content_type.startswith("image/"):
        try:
            import pytesseract  # type: ignore
            from PIL import Image, ImageOps  # type: ignore

            img = ImageOps.autocontrast(ImageOps.grayscale(Image.open(io.BytesIO(data))))
            text = pytesseract.image_to_string(img, config="--psm 6")
            lines = [l.strip() for l in text.splitlines() if l.strip()]
            if lines:
                return lines, "tesseract"
        except Exception:
            pass
    return STUB_LINES, "stub"
