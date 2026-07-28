import uuid
from datetime import date, datetime

from pydantic import BaseModel


class InvoiceLineItem(BaseModel):
    product_id: uuid.UUID | None = None
    description: str
    hsn_code: str | None = None
    qty: float
    unit: str = "pcs"
    unit_price: float
    gst_rate: float = 18
    amount: float


class InvoiceBase(BaseModel):
    contact_id: uuid.UUID | None = None
    invoice_type: str = "sale"
    invoice_date: date | None = None
    due_date: date | None = None
    items: list[InvoiceLineItem]
    subtotal: float = 0
    cgst_amount: float = 0
    sgst_amount: float = 0
    igst_amount: float = 0
    total_tax: float = 0
    discount_amount: float = 0
    total_amount: float = 0
    payment_mode: str | None = None
    notes: str | None = None


class InvoiceCreate(InvoiceBase):
    supply_type: str = "intra"  # intra | inter


class InvoiceUpdate(BaseModel):
    items: list[InvoiceLineItem] | None = None
    payment_mode: str | None = None
    notes: str | None = None
    payment_status: str | None = None


class InvoiceOut(InvoiceBase):
    id: uuid.UUID
    tenant_id: uuid.UUID
    invoice_number: str
    paid_amount: float
    outstanding_amount: float
    payment_status: str
    whatsapp_sent: bool
    pdf_url: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class RecordPaymentRequest(BaseModel):
    amount: float
    payment_mode: str
    payment_date: date | None = None
    reference_number: str | None = None
    notes: str | None = None
