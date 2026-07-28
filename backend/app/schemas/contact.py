import uuid
from datetime import date, datetime

from pydantic import BaseModel


class ContactBase(BaseModel):
    name: str
    mobile: str
    email: str | None = None
    company: str | None = None
    city: str | None = None
    address: str | None = None
    gstin: str | None = None
    contact_type: str = "customer"
    credit_days: int = 0
    credit_limit: float = 0
    status: str = "Active"
    tags: list[str] = []
    notes: str | None = None
    custom_fields: dict = {}


class ContactCreate(ContactBase):
    pass


class ContactUpdate(BaseModel):
    name: str | None = None
    mobile: str | None = None
    email: str | None = None
    company: str | None = None
    city: str | None = None
    address: str | None = None
    gstin: str | None = None
    contact_type: str | None = None
    credit_days: int | None = None
    credit_limit: float | None = None
    status: str | None = None
    tags: list[str] | None = None
    notes: str | None = None
    custom_fields: dict | None = None


class ContactOut(ContactBase):
    id: uuid.UUID
    tenant_id: uuid.UUID
    outstanding_amount: float
    last_order_date: date | None = None
    last_payment_date: date | None = None
    total_purchases: float
    total_paid: float
    created_at: datetime

    model_config = {"from_attributes": True}
