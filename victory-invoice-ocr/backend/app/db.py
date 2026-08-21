"""
Persistence, shared by Invoice Processing and Bank Categorization.

Backend is selected by DATABASE_URL:
- Set (postgresql://...) -> AWS RDS PostgreSQL, all tables namespaced under the
  "victory" schema (never "public") so this app's tables can never collide with or
  be queried alongside another app's tables (e.g. EstateCFO) on a shared RDS instance.
  SSL is required — see PG_CONNECT_ARGS below; connecting without TLS is refused.
- Unset -> falls back to a local SQLite file (backend/storage/app.db). This was the
  original persistence layer before RDS Postgres was set up; kept as the local-dev
  default so `uvicorn app.main:app --reload` still works with zero external
  dependencies. Not encrypted at rest — do not point this at real client data outside
  of local development once DATABASE_URL is available.
"""
import json
import os
import time
import uuid

from dotenv import load_dotenv
from sqlalchemy import create_engine, Column, String, Float, Integer, Boolean, Text

# Self-contained: don't rely on some other module (e.g. app.core.config) happening to
# import first and load .env as a side effect — that broke scripts/migrate_to_postgres.py,
# which imports this module directly.
load_dotenv()
from sqlalchemy.orm import declarative_base, sessionmaker

DB_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "storage")
os.makedirs(DB_DIR, exist_ok=True)
SQLITE_PATH = os.path.join(DB_DIR, "app.db")

DATABASE_URL = os.getenv("DATABASE_URL", "")
PG_SCHEMA = "victory"

if DATABASE_URL:
    # Refuse to connect without TLS — this holds real client financial data once
    # migrated. `sslmode=require` matches the connection string convention requested
    # for the RDS instance; also passed explicitly via connect_args as a backstop in
    # case DATABASE_URL doesn't already include it.
    connect_args = {"sslmode": "require"} if "sslmode" not in DATABASE_URL else {}
    engine = create_engine(DATABASE_URL, connect_args=connect_args, pool_pre_ping=True)
    IS_POSTGRES = True
else:
    engine = create_engine(f"sqlite:///{SQLITE_PATH}", connect_args={"check_same_thread": False})
    IS_POSTGRES = False

SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
Base = declarative_base()
_TABLE_ARGS = {"schema": PG_SCHEMA} if IS_POSTGRES else {}


def new_id() -> str:
    return str(uuid.uuid4())


class InvoiceRecord(Base):
    __tablename__ = "invoices"
    __table_args__ = _TABLE_ARGS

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
    __table_args__ = _TABLE_ARGS

    id = Column(String, primary_key=True, default=new_id)
    upload_batch_id = Column(String, nullable=True, index=True)
    created_at = Column(Float, nullable=False, default=time.time)

    date = Column(String, nullable=True)          # raw "Date" column value, as provided
    # Pre-shortened by the source data (e.g. "BOA 0593") — displayed as-is when it
    # matches that shape. When flagged as NOT pre-shortened, this column holds the
    # already-masked (last-4) value — see bank_import.py's mask_bank_account_no();
    # the raw value never reaches this table.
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
    # True for rows tied to one of the specific personal-card "Bank Account No." refs
    # (see bank_import.EXCLUDED_BANK_REFS) — kept in the DB (never deleted) but excluded
    # from Cash In/Cash Out, category totals, and every other dashboard total. Their
    # positive-amount sum still powers the separate "Credit Card Expenses" KPI.
    excluded_from_totals = Column(Boolean, nullable=False, default=False, index=True)


class CategorizationRule(Base):
    __tablename__ = "categorization_rules"
    __table_args__ = _TABLE_ARGS

    id = Column(Integer, primary_key=True, autoincrement=True)
    qb_account = Column(String, nullable=False)
    field = Column(String, nullable=False, default="both")  # party|description|both
    pattern = Column(String, nullable=False)  # lowercase substring/keyword
    priority = Column(Integer, nullable=False, default=100)  # lower runs first
    is_recurring = Column(Boolean, nullable=False, default=False)
    active = Column(Boolean, nullable=False, default=True)


def init_db():
    if IS_POSTGRES:
        from sqlalchemy import text
        from sqlalchemy.exc import ProgrammingError
        try:
            with engine.begin() as conn:
                conn.execute(text(f"CREATE SCHEMA IF NOT EXISTS {PG_SCHEMA}"))
        except ProgrammingError as exc:
            # Expected in the normal case: victory_app deliberately has no CREATE
            # privilege on the database itself (least-privilege — see
            # scripts/setup_rds_victory_schema.py), only on the "victory" schema,
            # which an admin already created. CREATE SCHEMA IF NOT EXISTS still
            # requires database-level CREATE to even attempt the statement, even
            # when the schema already exists — so this is expected to fail here,
            # not a real error, as long as the schema does in fact already exist.
            if "permission denied" not in str(exc).lower():
                raise
    Base.metadata.create_all(engine)
    if IS_POSTGRES:
        from sqlalchemy import text
        with engine.begin() as conn:
            conn.execute(text(
                f"ALTER TABLE {PG_SCHEMA}.bank_transactions "
                f"ADD COLUMN IF NOT EXISTS excluded_from_totals BOOLEAN NOT NULL DEFAULT FALSE"
            ))


def dumps(obj) -> str:
    return json.dumps(obj or [])


def loads(text: str | None):
    if not text:
        return []
    try:
        return json.loads(text)
    except (TypeError, ValueError):
        return []
