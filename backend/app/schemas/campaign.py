import uuid
from datetime import datetime

from pydantic import BaseModel


class CampaignBase(BaseModel):
    name: str
    message_template: str | None = None
    campaign_type: str | None = None
    scheduled_at: datetime | None = None


class CampaignCreate(CampaignBase):
    target: str = "all"  # all | active | inactive | custom


class CampaignUpdate(BaseModel):
    name: str | None = None
    message_template: str | None = None
    campaign_type: str | None = None
    scheduled_at: datetime | None = None
    status: str | None = None


class CampaignOut(CampaignBase):
    id: uuid.UUID
    tenant_id: uuid.UUID
    sent_count: int
    delivered_count: int
    replied_count: int
    order_count: int
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}
