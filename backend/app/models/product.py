import uuid

from sqlalchemy import Boolean, ForeignKey, Numeric, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDMixin


class Product(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "products"

    tenant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("tenants.id"), index=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    category: Mapped[str] = mapped_column(String, nullable=True)
    sku: Mapped[str] = mapped_column(String, nullable=True)
    unit: Mapped[str] = mapped_column(String, default="pcs")
    purchase_price: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    selling_price: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    dealer_price: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    stock_qty: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    reorder_level: Mapped[float] = mapped_column(Numeric(14, 2), default=10)
    gst_rate: Mapped[float] = mapped_column(Numeric(5, 2), default=18)
    hsn_code: Mapped[str] = mapped_column(String, nullable=True)
    description: Mapped[str] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
