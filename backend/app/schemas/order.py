import uuid
from datetime import date, datetime

from pydantic import BaseModel


class OrderLineItem(BaseModel):
    product_id: uuid.UUID | None = None
    name: str
    qty: float
    unit_price: float
    amount: float


class OrderBase(BaseModel):
    contact_id: uuid.UUID | None = None
    items: list[OrderLineItem]
    total_amount: float = 0
    status: str = "Pending"
    delivery_address: str | None = None
    expected_delivery: date | None = None
    notes: str | None = None
    source: str = "manual"


class OrderCreate(OrderBase):
    pass


class OrderUpdate(BaseModel):
    items: list[OrderLineItem] | None = None
    total_amount: float | None = None
    status: str | None = None
    delivery_address: str | None = None
    expected_delivery: date | None = None
    notes: str | None = None


class OrderOut(OrderBase):
    id: uuid.UUID
    tenant_id: uuid.UUID
    order_number: str
    invoice_id: uuid.UUID | None = None
    created_at: datetime

    model_config = {"from_attributes": True}
