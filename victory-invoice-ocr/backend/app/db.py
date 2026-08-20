"""
SQLite persistence, shared by Invoice Processing and Bank Categorization.

Note: the original Invoice Processing section held data in an in-memory dict that
was lost on every backend restart. This module introduces the app's first real
persistence layer (a local SQLite file) so both invoice records and bank
transaction/categorization data survive restarts, as required for Section 2.
"""
import json
import os
import time
import uuid

from sqlalchemy import create_engine, Column, String, Float, Integer, Boolean, Text
from sqlalchemy.orm import declarative_base, sessionmaker

DB_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "storage")
os.makedirs(DB_DIR, exist_ok=True)
DB_PATH = os.path.join(DB_DIR, "app.db")

engine = create_engine(f"sqlite:///{DB_PATH}", connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
Base = declarative_base()


def new_id() -> str:
    return str(uuid.uuid4())


class InvoiceRecord(Base):
    __tablename__ = "invoices"

    id = Column(String, primary_key=True, default=new_id)
    filename = Column(String, nullable=False)
    status = Column(String, nullable=False, default="processing")  # processing|review|confirmed|failed
    created_at = Column(Float, nullable=False, default=time.time)
    # "ocr" (AWS Textract, from an uploaded PDF/image) or "excel" (client-provided
    # invoice spreadsheet, see invoice_import.py) — never a guess, always known at
    # creation time. Confidence fields only apply to "ocr" rows.
    source = Column(String, nullable=False, default="ocr")
    invoice_number = Column(String, nullable=True)
    vendor_name = Column(String, nullable=True)
    invoice_date = Column(String, nullable=True)
    due_date = Column(String, nullable=True)
    project_name = Column(String, nullable=True)
    po_number = Column(String, nullable=True)
    description = Column(String, nullable=True)
    line_items_json = Column(Text, nullable=True)
    total_amount = Column(Float, nullable=True)
    subtotal_amount = Column(Float, nullable=True)
    payment_terms = Column(String, nullable=True)
    confidence = Column(Float, nullable=True)
    confidence_level = Column(String, nullable=True)
    field_confidences_json = Column(Text, nullable=True)
    error = Column(String, nullable=True)
    # Real (not illustrative) signal for AP Process Quality's "Error Corrections/Cycle" —
    # incremented on every field edit made in Review before Confirm. See ap_quality.py.
    edit_count = Column(Integer, nullable=False, default=0)


class BankTransaction(Base):
    __tablename__ = "bank_transactions"

    id = Column(String, primary_key=True, default=new_id)
    upload_batch_id = Column(String, nullable=True, index=True)
    created_at = Column(Float, nullable=False, default=time.time)

    date = Column(String, nullable=True)          # raw "Date" column value, as provided
    # Pre-shortened by the source data (e.g. "BOA 0593") — displayed as-is, never
    # masked further, never concatenated with other identifying fields. See
    # bank_import.py's is_suspicious_bank_account() for the upload-time data-quality check.
    bank_account_no = Column(String, nullable=True)
    bank_account_flagged = Column(Boolean, nullable=False, default=False)
    property_name = Column(String, nullable=True, index=True)  # "Property" column in the source file
    entity_name = Column(String, nullable=True, index=True)
    function_name = Column(String, nullable=True)
    party_name = Column(String, nullable=True)
    description = Column(String, nullable=True)
    amount = Column(Float, nullable=False, default=0.0)

    qb_account = Column(String, nullable=True, index=True)
    status = Column(String, nullable=False, default="needs_review", index=True)  # matched|recurring|needs_review
    matched_rule_id = Column(Integer, nullable=True)
    # Whether a Function Name rule (the primary match key) resolved this row — see
    # categorization.py. False even when a Party/Description fallback rule matched.
    function_matched = Column(Boolean, nullable=False, default=False)
    # True when the matched qb_account belongs to the "Flagged Personal" section —
    # see categorization.is_personal_account().
    is_personal = Column(Boolean, nullable=False, default=False)
    manually_edited = Column(Boolean, nullable=False, default=False)


class CategorizationRule(Base):
    __tablename__ = "categorization_rules"

    id = Column(Integer, primary_key=True, autoincrement=True)
    qb_account = Column(String, nullable=False)
    field = Column(String, nullable=False, default="both")  # party|description|both
    pattern = Column(String, nullable=False)  # lowercase substring/keyword
    priority = Column(Integer, nullable=False, default=100)  # lower runs first
    is_recurring = Column(Boolean, nullable=False, default=False)
    active = Column(Boolean, nullable=False, default=True)


def init_db():
    Base.metadata.create_all(engine)


def dumps(obj) -> str:
    return json.dumps(obj or [])


def loads(text: str | None):
    if not text:
        return []
    try:
        return json.loads(text)
    except (TypeError, ValueError):
        return []
