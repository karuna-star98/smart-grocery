from fastapi import FastAPI, HTTPException, UploadFile
from barcode import lookup
from ocr import extract_lines
from parser import parse_receipt

MAX_BYTES = 5 * 1024 * 1024
ALLOWED = {"image/jpeg", "image/png", "image/webp", "application/pdf"}

app = FastAPI(title="Grocery Ingest Service", version="1.0.0")


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/ocr/receipt")
async def ocr(file: UploadFile):
    if file.content_type not in ALLOWED:
        raise HTTPException(415, "Unsupported file type")
    data = await file.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "File too large (max 5MB)")
    lines, engine = extract_lines(data, file.content_type or "")
    return {"items": parse_receipt(lines), "engine": engine, "lines": lines}


@app.get("/barcode/{code}")
def by_barcode(code: str):
    if not code.isdigit() or not 8 <= len(code) <= 14:
        raise HTTPException(422, "Barcode must be 8-14 digits")
    return lookup(code)
