import uuid
from datetime import date


def calculate_gst(amount: float, gst_rate: float, supply_type: str = "intra") -> dict:
    """supply_type: 'intra' (CGST+SGST) or 'inter' (IGST)"""
    if supply_type == "intra":
        half = amount * (gst_rate / 2) / 100
        return {"cgst": round(half, 2), "sgst": round(half, 2), "igst": 0.0, "total": round(half * 2, 2)}
    igst = amount * gst_rate / 100
    return {"cgst": 0.0, "sgst": 0.0, "igst": round(igst, 2), "total": round(igst, 2)}


def generate_invoice_number(sequence: int, prefix: str = "INV") -> str:
    year = date.today().year
    return f"{prefix}-{year}-{sequence:03d}"


def generate_order_number(sequence: int) -> str:
    year = date.today().year
    return f"ORD-{year}-{sequence:03d}"


def generate_po_number(sequence: int) -> str:
    year = date.today().year
    return f"PO-{year}-{sequence:03d}"


def new_id() -> uuid.UUID:
    return uuid.uuid4()
