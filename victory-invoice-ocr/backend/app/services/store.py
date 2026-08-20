"""
Invoice persistence, backed by SQLite (app/db.py). Bank account number and Tax
ID/EIN are never extracted in the first place (see textract.py's DENY_FIELD_TYPES)
— the InvoiceRecord table has no column capable of holding either, so there is
nothing to leak downstream or persist to disk.
"""
import time
from dataclasses import dataclass, field
from typing import Optional

from app.core.config import settings
from app.db import InvoiceRecord, SessionLocal, dumps, loads, new_id


@dataclass
class Invoice:
    id: str
    filename: str
    status: str
    created_at: float
    source: str = "ocr"
    invoice_number: Optional[str] = None
    vendor_name: Optional[str] = None
    invoice_date: Optional[str] = None
    due_date: Optional[str] = None
    project_name: Optional[str] = None
    po_number: Optional[str] = None
    description: Optional[str] = None
    line_items: list = field(default_factory=list)
    total_amount: Optional[float] = None
    subtotal_amount: Optional[float] = None
    payment_terms: Optional[str] = None
    confidence: Optional[float] = None
    confidence_level: Optional[str] = None
    field_confidences: dict = field(default_factory=dict)
    error: Optional[str] = None
    edit_count: int = 0

    def to_public_dict(self) -> dict:
        d = dict(self.__dict__)
        return d


def _to_dataclass(row: InvoiceRecord) -> Invoice:
    return Invoice(
        id=row.id,
        filename=row.filename,
        status=row.status,
        created_at=row.created_at,
        source=row.source or "ocr",
        invoice_number=row.invoice_number,
        vendor_name=row.vendor_name,
        invoice_date=row.invoice_date,
        due_date=row.due_date,
        project_name=row.project_name,
        po_number=row.po_number,
        description=row.description,
        line_items=loads(row.line_items_json),
        total_amount=row.total_amount,
        subtotal_amount=row.subtotal_amount,
        payment_terms=row.payment_terms,
        confidence=row.confidence,
        confidence_level=row.confidence_level,
        field_confidences=loads(row.field_confidences_json) or {},
        error=row.error,
        edit_count=row.edit_count or 0,
    )


_COLUMN_FIELDS = {
    "filename", "status", "source", "invoice_number", "vendor_name", "invoice_date", "due_date",
    "project_name", "po_number", "description", "total_amount", "subtotal_amount", "payment_terms",
    "confidence", "confidence_level", "error", "edit_count",
}


class InvoiceStore:
    def add(self, filename: str) -> Invoice:
        """OCR flow: create a bare 'processing' row, filled in later via update()."""
        return self.create(filename=filename, status="processing", source="ocr")

    def create(self, **fields) -> Invoice:
        """Excel-import flow (and OCR's add()): create a fully- or partially-populated
        row in one shot."""
        with SessionLocal() as db:
            row = InvoiceRecord(id=new_id(), created_at=time.time())
            for k, v in fields.items():
                if k == "line_items":
                    row.line_items_json = dumps(v)
                elif k == "field_confidences":
                    row.field_confidences_json = dumps(v)
                elif k in _COLUMN_FIELDS:
                    setattr(row, k, v)
            db.add(row)
            db.commit()
            db.refresh(row)
            return _to_dataclass(row)

    def get(self, invoice_id: str) -> Optional[Invoice]:
        with SessionLocal() as db:
            row = db.get(InvoiceRecord, invoice_id)
            return _to_dataclass(row) if row else None

    def update(self, invoice_id: str, **fields) -> Optional[Invoice]:
        with SessionLocal() as db:
            row = db.get(InvoiceRecord, invoice_id)
            if row is None:
                return None
            for k, v in fields.items():
                if k == "line_items":
                    row.line_items_json = dumps(v)
                elif k == "field_confidences":
                    row.field_confidences_json = dumps(v)
                elif k in _COLUMN_FIELDS:
                    setattr(row, k, v)
            db.commit()
            db.refresh(row)
            return _to_dataclass(row)

    def all(self) -> list[Invoice]:
        with SessionLocal() as db:
            rows = db.query(InvoiceRecord).order_by(InvoiceRecord.created_at).all()
            return [_to_dataclass(r) for r in rows]

    def purge_expired(self) -> list[Invoice]:
        cutoff = time.time() - settings.file_expiry_hours * 3600
        with SessionLocal() as db:
            rows = db.query(InvoiceRecord).filter(InvoiceRecord.created_at < cutoff).all()
            expired = [_to_dataclass(r) for r in rows]
            for r in rows:
                db.delete(r)
            db.commit()
            return expired


store = InvoiceStore()
