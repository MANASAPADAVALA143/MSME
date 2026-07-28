import uuid
from datetime import date

from sqlalchemy import Date, ForeignKey, JSON, Numeric, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDMixin


class Contact(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "contacts"

    tenant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("tenants.id"), index=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    mobile: Mapped[str] = mapped_column(String, nullable=False)
    email: Mapped[str] = mapped_column(String, nullable=True)
    company: Mapped[str] = mapped_column(String, nullable=True)
    city: Mapped[str] = mapped_column(String, nullable=True)
    address: Mapped[str] = mapped_column(Text, nullable=True)
    gstin: Mapped[str] = mapped_column(String, nullable=True)
    contact_type: Mapped[str] = mapped_column(String, default="customer")
    credit_days: Mapped[int] = mapped_column(default=0)
    credit_limit: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    outstanding_amount: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    last_order_date: Mapped[date] = mapped_column(Date, nullable=True)
    last_payment_date: Mapped[date] = mapped_column(Date, nullable=True)
    total_purchases: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    total_paid: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    status: Mapped[str] = mapped_column(String, default="Active")
    tags: Mapped[list[str]] = mapped_column(JSON, default=list)
    notes: Mapped[str] = mapped_column(Text, nullable=True)
    custom_fields: Mapped[dict] = mapped_column(JSON, default=dict)
