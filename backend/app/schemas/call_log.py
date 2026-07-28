import uuid
from datetime import datetime

from pydantic import BaseModel


class CallLogBase(BaseModel):
    caller_name: str | None = None
    caller_number: str | None = None
    transcript: str | None = None
    order_details: str | None = None
    callback_time: str | None = None
    product_enquiry: str | None = None
    call_duration: int | None = None
    status: str = "Pending"


class CallLogUpdate(BaseModel):
    status: str | None = None
    callback_time: str | None = None
    order_details: str | None = None
    whatsapp_alert_sent: bool | None = None


class CallLogOut(CallLogBase):
    id: uuid.UUID
    tenant_id: uuid.UUID
    whatsapp_alert_sent: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class VapiWebhookPayload(BaseModel):
    caller_name: str | None = None
    caller_number: str | None = None
    transcript: str | None = None
    order_details: str | None = None
    callback_time: str | None = None
    product_enquiry: str | None = None
    call_duration: int | None = None
    tenant_id: uuid.UUID
