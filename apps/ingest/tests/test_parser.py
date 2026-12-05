import os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from parser import parse_line, parse_receipt
from barcode import lookup


def test_spec_lines():
    items = parse_receipt(["Amul Milk 1L 64.00", "Tomato 1kg 32.00", "Parle-G 1 pack 10.00"])
    assert [(i["name"], i["qty"], i["unit"], i["price"]) for i in items] == [
        ("Amul Milk", 1, "L", 64.0), ("Tomato", 1, "KG", 32.0), ("Parle-G", 1, "PACK", 10.0)]


def test_skips_totals_and_handles_multiplier():
    assert parse_line("GST 18% 12.00") is None
    assert parse_line("TOTAL 106.00") is None
    it = parse_line("2 x Bread 80.00")
    assert it and it["qty"] == 2 and it["name"] == "Bread"


def test_grams():
    it = parse_line("Basmati Rice 500g 55")
    assert it["qty"] == 500 and it["unit"] == "G"


def test_barcode():
    assert lookup("8901262010016")["name"] == "Amul Milk"
    assert lookup("123456789012")["name"] == "Unknown"
