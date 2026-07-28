import uuid
from datetime import date, datetime

from pydantic import BaseModel


class POLineItem(BaseModel):
    product_id: uuid.UUID | None = None
    name: str
    qty: float
    unit_price: float
    amount: float


class PurchaseOrderBase(BaseModel):
    supplier_name: str | None = None
    supplier_mobile: str | None = None
    items: list[POLineItem]
    total_amount: float = 0
    status: str = "Draft"
    expected_date: date | None = None
    notes: str | None = None


class PurchaseOrderCreate(PurchaseOrderBase):
    pass


class PurchaseOrderUpdate(BaseModel):
    supplier_name: str | None = None
    supplier_mobile: str | None = None
    items: list[POLineItem] | None = None
    total_amount: float | None = None
    status: str | None = None
    expected_date: date | None = None
    notes: str | None = None


class PurchaseOrderOut(PurchaseOrderBase):
    id: uuid.UUID
    tenant_id: uuid.UUID
    po_number: str
    auto_generated: bool
    created_at: datetime

    model_config = {"from_attributes": True}
