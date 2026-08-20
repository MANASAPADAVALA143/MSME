import io

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill

from app.services.store import Invoice

# No Bank Account or Tax ID columns — those fields are never extracted (see
# textract.py's DENY_FIELD_TYPES), so there is nothing to include or mask here.
COLUMNS = ["Invoice #", "Vendor", "Date", "Due Date", "Project", "Amount", "Payment Terms", "Status"]


def build_export_rows(invoices: list[Invoice]) -> list[dict]:
    """Only confirmed invoices."""
    rows = []
    for inv in invoices:
        if inv.status != "confirmed":
            continue
        rows.append({
            "Invoice #": inv.invoice_number or "",
            "Vendor": inv.vendor_name or "",
            "Date": inv.invoice_date or "",
            "Due Date": inv.due_date or "",
            "Project": inv.project_name or "",
            "Amount": inv.total_amount if inv.total_amount is not None else "",
            "Payment Terms": inv.payment_terms or "",
            "Status": "Confirmed",
        })
    return rows


def generate_excel(invoices: list[Invoice]) -> bytes:
    rows = build_export_rows(invoices)

    wb = Workbook()
    ws = wb.active
    ws.title = "Confirmed Invoices"

    header_fill = PatternFill(start_color="0F1E33", end_color="0F1E33", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True, size=10)

    for col_idx, col_name in enumerate(COLUMNS, start=1):
        cell = ws.cell(row=1, column=col_idx, value=col_name)
        cell.fill = header_fill
        cell.font = header_font

    for row_idx, row in enumerate(rows, start=2):
        for col_idx, col_name in enumerate(COLUMNS, start=1):
            ws.cell(row=row_idx, column=col_idx, value=row[col_name])

    widths = [16, 28, 12, 12, 26, 14, 14, 12]
    for col_idx, width in enumerate(widths, start=1):
        ws.column_dimensions[chr(64 + col_idx)].width = width

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf.read()
