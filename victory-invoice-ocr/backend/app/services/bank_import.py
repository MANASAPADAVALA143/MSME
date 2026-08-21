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

# Real Victory export files aren't perfectly uniform: header row isn't always row 1 (title/
# blank rows above it), and column names vary in case ("party name" vs "Party Name"). Matching
# is case-insensitive and whitespace-normalized; header-row detection scans the first several
# rows rather than assuming row 1. See _norm_col(), _find_header_row_index().
_HEADER_SCAN_ROWS = 20

# Victory's consolidated bank transaction workbook is a multi-sheet bank reconciliation
# file (per-account recon tabs, summary tabs, etc.). The actual transaction ledger lives
# on a sheet named "All Bank Transactions" — that's the only sheet this app reads from.
TRANSACTIONS_SHEET_NAME = "all bank transactions"

# "Bank Account No." in the source data is expected to already be pre-shortened (e.g.
# "BOA 0593" — bank initials + last 4 digits) and is displayed as-is when it matches that
# shape — nothing to mask there. This regex catches the opposite failure mode: a value
# that looks like it was NOT pre-shortened (a real account number slipped through). When
# that happens, mask_bank_account_no() below masks it to last-4 before it ever reaches a
# row dict, the database, an API response, or an export file — the source file is never
# trusted to have actually pre-shortened it correctly.
#
# The signal is a long RUN of consecutive digits (6+) — that's what an actual account
# number looks like. Total string length is NOT a reliable signal on its own: Victory's
# real reference values include descriptive card names alongside the digits (e.g.
# "#Chasefreedom3727", "Citi advantage - #1955"), which are legitimately longer than a
# generic "BANK ####" pattern but still only carry 4 digits — a length-only check
# incorrectly flagged these. Confirmed against Victory's real full set of valid
# references (19 values, longest 23 chars, none with more than 4 consecutive digits).
_LONG_DIGIT_RUN = re.compile(r"\d{6,}")

# Real "Bank Account No." reference values (specific credit card identifiers) that,
# per explicit user instruction, must be excluded entirely — never imported into the
# database at all, regardless of sign. Originally scoped to negative amounts only;
# extended to positive amounts too after the user identified real rows here (Peloton,
# American Phoenix travel charges, GiftHealth medical, etc. — genuine personal-expense-
# type spend) that were being counted as Cash In despite being expenses, not income.
# Not a categorization rule: these rows must not appear in Cash In/Out, any category
# total, any dashboard, anywhere, on this or any future upload. Matched
# case-insensitively, whitespace-collapsed.
_RAW_EXCLUDED_BANK_REFS = [
    "#AMEX1000", "#AMEX1002", "#AMEX5000", "#Chase9457", "#Chasefreedom3727",
    "#Chaseink4773", "#Chasesouthwest5512", "Chase - 9547", "Citi advantage - #1955",
]
_EXCLUDED_BANK_REFS = {re.sub(r"\s+", " ", v.strip()).lower() for v in _RAW_EXCLUDED_BANK_REFS}


def is_excluded_bank_reference(bank_account_no: str | None, amount: float) -> bool:
    ref_norm = re.sub(r"\s+", " ", (bank_account_no or "").strip()).lower()
    return ref_norm in _EXCLUDED_BANK_REFS


class ImportError_(Exception):
    pass


def is_suspicious_bank_account(value: str) -> bool:
    """True if a 'Bank Account No.' value looks like it may be a full, unshortened
    account number rather than the expected short reference format."""
    if not value:
        return False
    return bool(_LONG_DIGIT_RUN.search(value))


def mask_bank_account_no(value: str) -> str:
    """Last-4 masking, same discipline as the Invoice Processing bank/tax-ID exclusion:
    applied here, at parse time, before the value is ever assigned to a row dict — so a
    flagged (looks-unshortened) value never reaches the database, an API response, or an
    export file in raw form. Never called on already-short values (nothing to mask)."""
    digits_or_chars = "".join(ch for ch in value if ch.isalnum())
    if len(digits_or_chars) <= 4:
        return "••••" + digits_or_chars
    return "••••" + digits_or_chars[-4:]


def _norm_col(s) -> str:
    """Case-insensitive, whitespace-collapsed normalization for matching column names."""
    return re.sub(r"\s+", " ", str(s or "").strip()).casefold()


_REQUIRED_NORM_TO_CANONICAL = {_norm_col(c): c for c in REQUIRED_COLUMNS}
_REQUIRED_NORM_SET = set(_REQUIRED_NORM_TO_CANONICAL)


def _row_header_match(cells: list) -> dict[str, int] | None:
    """If `cells` looks like the header row (contains all required columns, under
    case/whitespace-insensitive matching), returns {canonical_name: column_index}.
    Otherwise returns None."""
    norm_cells = [_norm_col(c) for c in cells]
    found = {n: i for i, n in enumerate(norm_cells) if n}
    if not _REQUIRED_NORM_SET.issubset(found.keys()):
        return None
    return {_REQUIRED_NORM_TO_CANONICAL[n]: i for n, i in found.items() if n in _REQUIRED_NORM_TO_CANONICAL}


def _validate_extra_columns(cells: list, col_index: dict[str, int]):
    """Same discipline as before (reject unexpected columns, don't silently ignore a
    misnamed/misplaced field) — but now checked against whichever row was actually
    identified as the header row, not blindly row 1."""
    used_indexes = set(col_index.values())
    extra = [str(c).strip() for i, c in enumerate(cells) if c and str(c).strip() and i not in used_indexes]
    if extra:
        raise ImportError_(
            f"File columns don't match the required structure (unexpected column(s): {', '.join(extra)}). "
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
    excluded = is_excluded_bank_reference(bank_account_no, amount)
    flagged = is_suspicious_bank_account(bank_account_no)
    # Mask BEFORE this value is ever assigned into the row dict that becomes the DB record,
    # the API response, and the export file — the raw value lives only in this function's
    # local scope for the instant it takes to run the regex check above.
    safe_bank_account_no = mask_bank_account_no(bank_account_no) if flagged else bank_account_no
    del bank_account_no
    return {
        "date": date_str,
        "bank_account_no": safe_bank_account_no,
        "bank_account_flagged": flagged,
        "entity_name": entity_name,
        "property_name": property_name,
        "function_name": function_name,
        "party_name": party_name,
        "description": description,
        "amount": amount,
        # Kept in the DB (never dropped) but excluded from Cash In/Out, category totals,
        # and every other dashboard total — see excluded_from_totals on BankTransaction.
        "excluded_from_totals": excluded,
    }


def parse_bank_file(file_bytes: bytes, filename: str) -> tuple[list[dict], list[dict], int]:
    """Returns (rows, warnings, excluded_count). Warnings cover suspicious Bank
    Account No. values; excluded_count is how many rows are tagged
    excluded_from_totals — still imported, just kept out of every calculation."""
    lower = (filename or "").lower()
    if lower.endswith(".csv"):
        rows, excluded_count = _parse_csv(file_bytes)
    elif lower.endswith(".xlsx"):
        rows, excluded_count = _parse_xlsx(file_bytes)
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
    return rows, warnings, excluded_count


def _find_header_row_index(rows: list[list]) -> tuple[int, dict[str, int]]:
    for i, row in enumerate(rows[:_HEADER_SCAN_ROWS]):
        match = _row_header_match(row)
        if match:
            return i, match
    raise ImportError_(
        f"Could not find a header row containing all required columns in the first "
        f"{_HEADER_SCAN_ROWS} rows. Expected exactly: {', '.join(REQUIRED_COLUMNS)}"
    )


def _parse_csv(file_bytes: bytes) -> tuple[list[dict], int]:
    text = file_bytes.decode("utf-8-sig", errors="replace")
    all_rows = list(csv.reader(io.StringIO(text)))
    if not all_rows:
        raise ImportError_("File is empty.")

    header_idx, col_index = _find_header_row_index(all_rows)
    _validate_extra_columns(all_rows[header_idx], col_index)

    def get(row, col):
        idx = col_index.get(col)
        if idx is None or idx >= len(row):
            return ""
        return row[idx] or ""

    rows = []
    excluded_count = 0
    for raw_row in all_rows[header_idx + 1:]:
        if not any((v or "").strip() for v in raw_row):
            continue
        built = _build_row(
            date_str=get(raw_row, "Date").strip(),
            bank_account_no=get(raw_row, "Bank Account No.").strip(),
            entity_name=get(raw_row, "Entity").strip(),
            property_name=get(raw_row, "Property").strip(),
            function_name=get(raw_row, "Function Name").strip(),
            party_name=get(raw_row, "Party Name").strip(),
            description=get(raw_row, "Description").strip(),
            amount=_to_amount(get(raw_row, "Amount")),
        )
        if built["excluded_from_totals"]:
            excluded_count += 1
        rows.append(built)
    if not rows:
        raise ImportError_("No transaction rows found in the file.")
    return rows, excluded_count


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


def _parse_xlsx(file_bytes: bytes) -> tuple[list[dict], int]:
    try:
        wb = load_workbook(io.BytesIO(file_bytes), read_only=True, data_only=True)
    except Exception as exc:
        raise ImportError_(f"Could not read Excel file: {exc}") from exc

    ws = _select_worksheet(wb)
    all_rows = [list(r) for r in ws.iter_rows(values_only=True)]
    if not all_rows:
        raise ImportError_("File is empty.")

    header_idx, col_index = _find_header_row_index(all_rows)
    _validate_extra_columns(all_rows[header_idx], col_index)

    def get(row, col):
        idx = col_index.get(col)
        if idx is None or idx >= len(row):
            return None
        return row[idx]

    rows = []
    excluded_count = 0
    for raw_row in all_rows[header_idx + 1:]:
        if raw_row is None or all(c is None for c in raw_row):
            continue

        date_val = get(raw_row, "Date")
        if isinstance(date_val, (datetime.date, datetime.datetime)):
            date_str = date_val.strftime("%Y-%m-%d")
        else:
            date_str = str(date_val).strip() if date_val is not None else ""

        built = _build_row(
            date_str=date_str,
            bank_account_no=str(get(raw_row, "Bank Account No.") or "").strip(),
            entity_name=str(get(raw_row, "Entity") or "").strip(),
            property_name=str(get(raw_row, "Property") or "").strip(),
            function_name=str(get(raw_row, "Function Name") or "").strip(),
            party_name=str(get(raw_row, "Party Name") or "").strip(),
            description=str(get(raw_row, "Description") or "").strip(),
            amount=_to_amount(get(raw_row, "Amount")),
        )
        if built["excluded_from_totals"]:
            excluded_count += 1
        rows.append(built)
    if not rows:
        raise ImportError_("No transaction rows found in the file.")
    return rows, excluded_count
