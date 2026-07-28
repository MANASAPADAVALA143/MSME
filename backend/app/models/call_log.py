import uuid

from sqlalchemy import Boolean, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDMixin


class CallLog(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "call_logs"

    tenant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("tenants.id"), index=True)
    caller_name: Mapped[str] = mapped_column(String, nullable=True)
    caller_number: Mapped[str] = mapped_column(String, nullable=True)
    transcript: Mapped[str] = mapped_column(Text, nullable=True)
    order_details: Mapped[str] = mapped_column(Text, nullable=True)
    callback_time: Mapped[str] = mapped_column(String, nullable=True)
    product_enquiry: Mapped[str] = mapped_column(String, nullable=True)
    call_duration: Mapped[int] = mapped_column(nullable=True)
    status: Mapped[str] = mapped_column(String, default="Pending")
    whatsapp_alert_sent: Mapped[bool] = mapped_column(Boolean, default=False)
