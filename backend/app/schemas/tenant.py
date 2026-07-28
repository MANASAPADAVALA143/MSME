import uuid
from datetime import datetime

from pydantic import BaseModel


class TenantOut(BaseModel):
    id: uuid.UUID
    business_name: str
    industry: str
    owner_name: str | None = None
    owner_phone: str | None = None
    gstin: str | None = None
    address: str | None = None
    city: str | None = None
    state: str | None = None
    logo_url: str | None = None
    twilio_number: str | None = None
    vapi_assistant_id: str | None = None
    plan: str
    created_at: datetime

    model_config = {"from_attributes": True}


class TenantUpdate(BaseModel):
    business_name: str | None = None
    industry: str | None = None
    owner_name: str | None = None
    owner_phone: str | None = None
    gstin: str | None = None
    address: str | None = None
    city: str | None = None
    state: str | None = None
    logo_url: str | None = None
    twilio_number: str | None = None
    vapi_assistant_id: str | None = None
    plan: str | None = None
