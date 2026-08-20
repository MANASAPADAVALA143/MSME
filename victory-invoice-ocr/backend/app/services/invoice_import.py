"""
Parses client-provided invoice .xlsx/.csv files — a second ingestion path alongside
AWS Textract OCR (see textract.py), for when a vendor/client supplies invoices as a
spreadsheet instead of scanned documents. Pure local file parsing, no network calls.

Column set is a standard/normal set for US construction vendor invoices: the same
core fields Invoice Processing already tracks per invoice (Invoice #, Vendor, Date,
Due Date, Project, Amount, Payment Terms), plus PO Number and Description, which are
routine on US construction vendor invoices. Not yet confirmed against Victory's real
file — expect to adjust once they send an actual sample.
"""
import csv
import datetime
import io

from openpyxl import load_workbook

REQUIRED_COLUMNS = [
    "Invoice Number", "Vendor Name", "Invoice Date", "Due Date",
    "Project Name", "PO Number", "Description", "Amount", "Payment Terms",
]


class ImportError_(Exception):
    pass


def _normalize_header(cell) -> str:
    return str(cell).strip() if cell is not None else ""


def _validate_headers(headers: list[str]):
    normalized = [h.strip() for h in headers if h and str(h).strip()]
    missing = [c for c in REQUIRED_COLUMNS if c not in normalized]
    extra = [h for h in normalized if h not in REQUIRED_COLUMNS]
    if missing or extra:
        parts = []
        if missing:
            parts.append(f"missing column(s): {', '.join(missing)}")
        if extra:
            parts.append(f"unexpected column(s): {', '.join(extra)}")
        raise ImportError_(
            "File columns don't match the required structure (" + "; ".join(parts) + "). "
            f"Expected exactly: {', '.join(REQUIRED_COLUMNS)}"
        )


def _to_amount(raw):
    if raw is None or raw == "":
        return None
    if isinstance(raw, (int, float)):
        return float(raw)
    cleaned = str(raw).replace("$", "").replace(",", "").strip()
    negative = cleaned.startswith("(") and cleaned.endswith(")")
    if negative:
        cleaned = cleaned[1:-1]
    try:
        value = float(cleaned)
    except ValueError:
        raise ImportError_(f"Could not parse amount value: {raw!r}")
    return -value if negative else value


def _fmt_date(raw):
    if isinstance(raw, (datetime.date, datetime.datetime)):
        return raw.strftime("%m/%d/%Y")
    return str(raw).strip() if raw is not None else ""


def _build_row(invoice_number, vendor_name, invoice_date, due_date, project_name, po_number, description, amount, payment_terms):
    return {
        "invoice_number": invoice_number or None,
        "vendor_name": vendor_name or None,
        "invoice_date": invoice_date or None,
        "due_date": due_date or None,
        "project_name": project_name or None,
        "po_number": po_number or None,
        "description": description or None,
        "total_amount": amount,
        "payment_terms": payment_terms or None,
    }


def parse_invoice_file(file_bytes: bytes, filename: str) -> list[dict]:
    lower = (filename or "").lower()
    if lower.endswith(".csv"):
        return _parse_csv(file_bytes)
    if lower.endswith(".xlsx"):
        return _parse_xlsx(file_bytes)
    raise ImportError_("Only .xlsx and .csv files are accepted.")


def _parse_csv(file_bytes: bytes) -> list[dict]:
    text = file_bytes.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    headers = reader.fieldnames or []
    _validate_headers(headers)

    rows = []
    for raw_row in reader:
        if not any((v or "").strip() for v in raw_row.values()):
            continue
        rows.append(_build_row(
            invoice_number=(raw_row.get("Invoice Number") or "").strip(),
            vendor_name=(raw_row.get("Vendor Name") or "").strip(),
            invoice_date=(raw_row.get("Invoice Date") or "").strip(),
            due_date=(raw_row.get("Due Date") or "").strip(),
            project_name=(raw_row.get("Project Name") or "").strip(),
            po_number=(raw_row.get("PO Number") or "").strip(),
            description=(raw_row.get("Description") or "").strip(),
            amount=_to_amount(raw_row.get("Amount")),
            payment_terms=(raw_row.get("Payment Terms") or "").strip(),
        ))
    if not rows:
        raise ImportError_("No invoice rows found in the file.")
    return rows


def _parse_xlsx(file_bytes: bytes) -> list[dict]:
    try:
        wb = load_workbook(io.BytesIO(file_bytes), read_only=True, data_only=True)
    except Exception as exc:
        raise ImportError_(f"Could not read Excel file: {exc}") from exc

    ws = wb.active
    rows_iter = ws.iter_rows(values_only=True)
    try:
        header_row = next(rows_iter)
    except StopIteration:
        raise ImportError_("File is empty.")

    headers = [_normalize_header(c) for c in header_row]
    _validate_headers(headers)
    col_index = {h: i for i, h in enumerate(headers) if h}

    rows = []
    for raw_row in rows_iter:
        if raw_row is None or all(c is None for c in raw_row):
            continue

        def get(col):
            idx = col_index.get(col)
            if idx is None or idx >= len(raw_row):
                return None
            return raw_row[idx]

        rows.append(_build_row(
            invoice_number=str(get("Invoice Number") or "").strip(),
            vendor_name=str(get("Vendor Name") or "").strip(),
            invoice_date=_fmt_date(get("Invoice Date")),
            due_date=_fmt_date(get("Due Date")),
            project_name=str(get("Project Name") or "").strip(),
            po_number=str(get("PO Number") or "").strip(),
            description=str(get("Description") or "").strip(),
            amount=_to_amount(get("Amount")),
            payment_terms=str(get("Payment Terms") or "").strip(),
        ))
    if not rows:
        raise ImportError_("No invoice rows found in the file.")
    return rows
