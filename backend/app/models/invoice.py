import uuid
from datetime import date

from sqlalchemy import Boolean, Date, ForeignKey, JSON, Numeric, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDMixin


class Invoice(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "invoices"

    tenant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("tenants.id"), index=True)
    invoice_number: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    contact_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("contacts.id"), nullable=True)
    invoice_type: Mapped[str] = mapped_column(String, default="sale")
    invoice_date: Mapped[date] = mapped_column(Date, nullable=True)
    due_date: Mapped[date] = mapped_column(Date, nullable=True)
    items: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    subtotal: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    cgst_amount: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    sgst_amount: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    igst_amount: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    total_tax: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    discount_amount: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    total_amount: Mapped[float] = mapped_column(Numeric(14, 2), nullable=False, default=0)
    paid_amount: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    outstanding_amount: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    payment_mode: Mapped[str] = mapped_column(String, nullable=True)
    payment_status: Mapped[str] = mapped_column(String, default="Unpaid")
    notes: Mapped[str] = mapped_column(Text, nullable=True)
    whatsapp_sent: Mapped[bool] = mapped_column(Boolean, default=False)
    pdf_url: Mapped[str] = mapped_column(String, nullable=True)
