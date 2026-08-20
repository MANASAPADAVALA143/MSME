"""
Excel export for categorized bank transactions. "Bank Account No." is included
as-is (it's already pre-shortened, e.g. "BOA 0593") — never combined with any
other field in a way that could reconstruct more than what's already shown.

Column order: the original 8 uploaded columns, unchanged, then Category, then Status —
per spec, this is real appended data in the export file, not just a UI-only label.
"""
import io

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill

COLUMNS = [
    "Date", "Bank Account No.", "Entity", "Property", "Function Name",
    "Party Name", "Description", "Amount", "Category", "QB Account", "Status",
]


def _status_label(t: dict) -> str:
    if t.get("is_personal"):
        return "Flagged — Personal"
    if t.get("status") == "needs_review":
        return "Needs Review"
    return "Categorized"


def generate_bank_excel(transactions: list[dict]) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Bank Transactions"

    header_fill = PatternFill(start_color="0F1E33", end_color="0F1E33", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True, size=10)
    for col_idx, col_name in enumerate(COLUMNS, start=1):
        cell = ws.cell(row=1, column=col_idx, value=col_name)
        cell.fill = header_fill
        cell.font = header_font

    for row_idx, t in enumerate(transactions, start=2):
        values = [
            t.get("date") or "",
            t.get("bank_account_no") or "",
            t.get("entity_name") or "",
            t.get("property_name") or "",
            t.get("function_name") or "",
            t.get("party_name") or "",
            t.get("description") or "",
            t.get("amount"),
            t.get("category") or "",
            t.get("qb_account") or "",
            _status_label(t),
        ]
        for col_idx, value in enumerate(values, start=1):
            ws.cell(row=row_idx, column=col_idx, value=value)

    widths = [12, 14, 24, 22, 20, 26, 30, 12, 30, 34, 16]
    for col_idx, width in enumerate(widths, start=1):
        ws.column_dimensions[chr(64 + col_idx)].width = width

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf.read()
