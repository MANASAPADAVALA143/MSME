"""
Parses uploaded bank transaction .xlsx/.csv files. Pure local file parsing —
openpyxl / csv from the standard library and this app's own dependencies only,
no network calls of any kind.
"""
import csv
import datetime
import io
import re

from openpyxl import load_workbook

REQUIRED_COLUMNS = ["Date", "Bank Account No.", "Entity", "Property", "Function Name", "Party Name", "Description", "Amount"]

# Victory's consolidated bank transaction workbook is a multi-sheet bank reconciliation
# file (per-account recon tabs, summary tabs, etc.). The actual transaction ledger lives
# on a sheet named "All Bank Transactions" — that's the only sheet this app reads from.
TRANSACTIONS_SHEET_NAME = "all bank transactions"

# "Bank Account No." in the source data is already pre-shortened (e.g. "BOA 0593" — bank
# initials + last 4 digits). We never shorten it further here (nothing to mask — see
# categorization.py/bank_service.py, this field is never combined with other identifying
# data anywhere in this app). This regex instead flags the opposite failure mode: a value
# that looks like it was NOT pre-shortened (a real account number slipped through) so a
# human can catch a future data-prep mistake before it lands in this app at all.
_LONG_DIGIT_RUN = re.compile(r"\d{6,}")
_MAX_EXPECTED_LENGTH = 12  # generous headroom over "BANK 9999" (9 chars)


class ImportError_(Exception):
    pass


def is_suspicious_bank_account(value: str) -> bool:
    """True if a 'Bank Account No.' value looks like it may be a full, unshortened
    account number rather than the expected short reference format."""
    if not value:
        return False
    return bool(_LONG_DIGIT_RUN.search(value)) or len(value) > _MAX_EXPECTED_LENGTH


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


def _to_amount(raw) -> float:
    if raw is None or raw == "":
        return 0.0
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


def _build_row(date_str, bank_account_no, entity_name, property_name, function_name, party_name, description, amount) -> dict:
    flagged = is_suspicious_bank_account(bank_account_no)
    return {
        "date": date_str,
        "bank_account_no": bank_account_no,
        "bank_account_flagged": flagged,
        "entity_name": entity_name,
        "property_name": property_name,
        "function_name": function_name,
        "party_name": party_name,
        "description": description,
        "amount": amount,
    }


def parse_bank_file(file_bytes: bytes, filename: str) -> tuple[list[dict], list[dict]]:
    """Returns (rows, warnings). Warnings currently cover suspicious Bank Account No. values."""
    lower = (filename or "").lower()
    if lower.endswith(".csv"):
        rows = _parse_csv(file_bytes)
    elif lower.endswith(".xlsx"):
        rows = _parse_xlsx(file_bytes)
    else:
        raise ImportError_("Only .xlsx and .csv files are accepted.")

    warnings = [
        {
            "row": i + 1,
            "bank_account_no": r["bank_account_no"],
            "reason": "Looks like a full/unshortened account number, not the expected short reference format (e.g. 'BOA 0593').",
        }
        for i, r in enumerate(rows) if r["bank_account_flagged"]
    ]
    return rows, warnings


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
            date_str=(raw_row.get("Date") or "").strip(),
            bank_account_no=(raw_row.get("Bank Account No.") or "").strip(),
            entity_name=(raw_row.get("Entity") or "").strip(),
            property_name=(raw_row.get("Property") or "").strip(),
            function_name=(raw_row.get("Function Name") or "").strip(),
            party_name=(raw_row.get("Party Name") or "").strip(),
            description=(raw_row.get("Description") or "").strip(),
            amount=_to_amount(raw_row.get("Amount")),
        ))
    if not rows:
        raise ImportError_("No transaction rows found in the file.")
    return rows


def _select_worksheet(wb):
    """Prefer the 'All Bank Transactions' sheet — the transaction ledger tab in Victory's
    multi-sheet bank reconciliation workbook — over whichever sheet happens to be active
    (e.g. a per-account recon summary tab)."""
    for name in wb.sheetnames:
        if name.strip().lower() == TRANSACTIONS_SHEET_NAME:
            return wb[name]
    for name in wb.sheetnames:
        if TRANSACTIONS_SHEET_NAME in name.strip().lower():
            return wb[name]
    return wb.active


def _parse_xlsx(file_bytes: bytes) -> list[dict]:
    try:
        wb = load_workbook(io.BytesIO(file_bytes), read_only=True, data_only=True)
    except Exception as exc:
        raise ImportError_(f"Could not read Excel file: {exc}") from exc

    ws = _select_worksheet(wb)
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

        date_val = get("Date")
        if isinstance(date_val, (datetime.date, datetime.datetime)):
            date_str = date_val.strftime("%Y-%m-%d")
        else:
            date_str = str(date_val).strip() if date_val is not None else ""

        rows.append(_build_row(
            date_str=date_str,
            bank_account_no=str(get("Bank Account No.") or "").strip(),
            entity_name=str(get("Entity") or "").strip(),
            property_name=str(get("Property") or "").strip(),
            function_name=str(get("Function Name") or "").strip(),
            party_name=str(get("Party Name") or "").strip(),
            description=str(get("Description") or "").strip(),
            amount=_to_amount(get("Amount")),
        ))
    if not rows:
        raise ImportError_("No transaction rows found in the file.")
    return rows
