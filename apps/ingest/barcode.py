"""Barcode resolution: validate EAN/UPC, local catalog first, optional Open Food Facts, then stub."""
from __future__ import annotations
import json, os, urllib.request

CATALOG = {
    "8901262010016": {"name": "Amul Milk", "unit": "L", "category": "Dairy"},
    "8901262150019": {"name": "Amul Butter", "unit": "PACK", "category": "Dairy"},
    "8901719101215": {"name": "Parle-G Biscuits", "unit": "PACK", "category": "Snacks"},
    "8901058000290": {"name": "Maggi Noodles", "unit": "PACK", "category": "Pantry"},
    "8901030895555": {"name": "Surf Excel", "unit": "PACK", "category": "Household"},
    "8904004400410": {"name": "Aashirvaad Atta", "unit": "KG", "category": "Staples"},
    "8901491101837": {"name": "Lays Classic", "unit": "PACK", "category": "Snacks"},
    "8906001400011": {"name": "Tata Salt", "unit": "KG", "category": "Staples"},
}


def valid_checksum(code: str) -> bool:
    if not code.isdigit() or len(code) not in (8, 12, 13):
        return False
    digits = [int(c) for c in code]
    body, check = digits[:-1][::-1], digits[-1]
    total = sum(d * (3 if i % 2 == 0 else 1) for i, d in enumerate(body))
    return (10 - total % 10) % 10 == check


def _open_food_facts(code: str) -> dict | None:
    if os.getenv("ENABLE_OFF") != "1":
        return None
    try:
        with urllib.request.urlopen(f"https://world.openfoodfacts.org/api/v2/product/{code}.json", timeout=4) as r:
            p = json.load(r).get("product") or {}
        if not p.get("product_name"):
            return None
        cat = (p.get("categories_tags") or ["en:misc"])[0].split(":")[-1].replace("-", " ").title()
        return {"name": p["product_name"], "unit": "PACK", "category": cat}
    except Exception:
        return None


def lookup(code: str) -> dict:
    code = code.strip()
    base = {"barcode": code, "valid": valid_checksum(code)}
    if code in CATALOG:
        return {**base, **CATALOG[code], "source": "catalog"}
    off = _open_food_facts(code)
    if off:
        return {**base, **off, "source": "openfoodfacts"}
    if code.startswith("890"):  # Indian GS1 prefix, matches the original stub behaviour
        return {**base, "name": "Amul Milk", "unit": "L", "category": "Dairy", "source": "stub"}
    return {**base, "name": "Unknown", "unit": "PIECE", "category": "Misc", "source": "stub"}
