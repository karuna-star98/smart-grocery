"""Receipt line parser: turns raw OCR text lines into structured grocery items."""
from __future__ import annotations
import re
from typing import Iterable

UNIT_MAP = {
    "kg": "KG", "kgs": "KG", "g": "G", "gm": "G", "gms": "G", "gram": "G", "grams": "G",
    "l": "L", "ltr": "L", "ltrs": "L", "lt": "L", "litre": "L", "liter": "L", "litres": "L",
    "ml": "ML", "pc": "PIECE", "pcs": "PIECE", "piece": "PIECE", "pieces": "PIECE", "nos": "PIECE",
    "pack": "PACK", "packs": "PACK", "pkt": "PACK", "pkts": "PACK", "packet": "PACK",
}
SKIP = re.compile(
    r"\b(total|sub\s*total|subtotal|gst|cgst|sgst|igst|tax|vat|change|cash|card|upi|invoice|bill|"
    r"receipt|thank|visit|phone|ph|tel|date|time|round|discount|saved|mrp\s*total|items?:)\b", re.I)
PRICE_AT_END = re.compile(r"(?:₹|rs\.?|inr)?\s*(\d{1,6}(?:[.,]\d{1,2})?)\s*$", re.I)
QTY_UNIT = re.compile(r"(?<![\w.])(\d+(?:\.\d+)?)\s*(" + "|".join(sorted(UNIT_MAP, key=len, reverse=True)) + r")\b", re.I)
LEAD_QTY = re.compile(r"^\s*(\d+(?:\.\d+)?)\s*[x@*]\s*", re.I)


def normalize_unit(token: str | None) -> str:
    return UNIT_MAP.get((token or "").lower().strip(), "PIECE")


def parse_line(line: str) -> dict | None:
    raw = line.strip()
    if len(raw) < 4 or SKIP.search(raw):
        return None
    m = PRICE_AT_END.search(raw)
    if not m:
        return None
    price = float(m.group(1).replace(",", "."))
    body = raw[: m.start()].strip(" -:|\t")
    if not body or not re.search(r"[A-Za-z]{2,}", body):
        return None

    qty, unit = 1.0, "PIECE"
    lead = LEAD_QTY.match(body)
    if lead:
        qty = float(lead.group(1))
        body = body[lead.end():]
    q = QTY_UNIT.search(body)
    if q:
        qty, unit = float(q.group(1)), normalize_unit(q.group(2))
        body = body[: q.start()] + " " + body[q.end():]
    name = re.sub(r"\s+", " ", re.sub(r"[^\w\s&'.\-]", " ", body)).strip(" .-")
    if len(name) < 2:
        return None
    confidence = 0.55 + (0.25 if q else 0) + (0.15 if re.fullmatch(r"[\w\s&'.\-]+", name) else 0)
    return {"name": name.title() if name.islower() or name.isupper() else name,
            "qty": qty, "unit": unit, "price": price, "confidence": round(min(confidence, 0.99), 2)}


def parse_receipt(lines: Iterable[str]) -> list[dict]:
    return [it for it in (parse_line(l) for l in lines) if it]
