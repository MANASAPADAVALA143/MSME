import uuid
from datetime import datetime

from pydantic import BaseModel


class ProductBase(BaseModel):
    name: str
    category: str | None = None
    sku: str | None = None
    unit: str = "pcs"
    purchase_price: float = 0
    selling_price: float = 0
    dealer_price: float = 0
    stock_qty: float = 0
    reorder_level: float = 10
    gst_rate: float = 18
    hsn_code: str | None = None
    description: str | None = None
    is_active: bool = True


class ProductCreate(ProductBase):
    pass


class ProductUpdate(BaseModel):
    name: str | None = None
    category: str | None = None
    sku: str | None = None
    unit: str | None = None
    purchase_price: float | None = None
    selling_price: float | None = None
    dealer_price: float | None = None
    stock_qty: float | None = None
    reorder_level: float | None = None
    gst_rate: float | None = None
    hsn_code: str | None = None
    description: str | None = None
    is_active: bool | None = None


class ProductOut(ProductBase):
    id: uuid.UUID
    tenant_id: uuid.UUID
    created_at: datetime

    model_config = {"from_attributes": True}
