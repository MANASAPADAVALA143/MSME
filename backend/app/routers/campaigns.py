import uuid
from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.campaign import Campaign
from app.models.contact import Contact
from app.models.user import User
from app.schemas.campaign import CampaignCreate, CampaignOut, CampaignUpdate
from app.services.whatsapp import whatsapp_service

router = APIRouter(prefix="/campaigns", tags=["campaigns"])


def _target_contacts(db: Session, tenant_id, target: str) -> list[Contact]:
    query = db.query(Contact).filter(Contact.tenant_id == tenant_id)
    if target == "active":
        query = query.filter(Contact.status == "Active")
    elif target == "inactive":
        cutoff = date.today() - timedelta(days=60)
        query = query.filter((Contact.last_order_date == None) | (Contact.last_order_date < cutoff))  # noqa: E711
    return query.all()


@router.get("", response_model=list[CampaignOut])
def list_campaigns(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(Campaign)
        .filter(Campaign.tenant_id == current_user.tenant_id)
        .order_by(Campaign.created_at.desc())
        .all()
    )


@router.post("", response_model=CampaignOut)
def create_campaign(
    payload: CampaignCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    campaign = Campaign(
        tenant_id=current_user.tenant_id,
        name=payload.name,
        message_template=payload.message_template,
        campaign_type=payload.campaign_type,
        scheduled_at=payload.scheduled_at,
        status="Scheduled" if payload.scheduled_at else "Draft",
    )
    db.add(campaign)
    db.commit()
    db.refresh(campaign)
    return campaign


@router.post("/{campaign_id}/send")
def send_campaign(
    campaign_id: uuid.UUID,
    target: str = "all",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    campaign = (
        db.query(Campaign)
        .filter(Campaign.id == campaign_id, Campaign.tenant_id == current_user.tenant_id)
        .first()
    )
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")

    contacts = _target_contacts(db, current_user.tenant_id, target)
    contact_dicts = [{"name": c.name, "mobile": c.mobile} for c in contacts]
    results = whatsapp_service.send_campaign_blast(contact_dicts, campaign.message_template or "")

    campaign.sent_count = len(results)
    campaign.status = "Completed"
    db.commit()
    return {"sent": len(results)}


@router.get("/{campaign_id}/stats")
def campaign_stats(
    campaign_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    campaign = (
        db.query(Campaign)
        .filter(Campaign.id == campaign_id, Campaign.tenant_id == current_user.tenant_id)
        .first()
    )
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    return {
        "sent_count": campaign.sent_count,
        "delivered_count": campaign.delivered_count,
        "replied_count": campaign.replied_count,
        "order_count": campaign.order_count,
    }


@router.put("/{campaign_id}", response_model=CampaignOut)
def update_campaign(
    campaign_id: uuid.UUID,
    payload: CampaignUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    campaign = (
        db.query(Campaign)
        .filter(Campaign.id == campaign_id, Campaign.tenant_id == current_user.tenant_id)
        .first()
    )
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(campaign, field, value)
    db.commit()
    db.refresh(campaign)
    return campaign


@router.delete("/{campaign_id}")
def delete_campaign(
    campaign_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    campaign = (
        db.query(Campaign)
        .filter(Campaign.id == campaign_id, Campaign.tenant_id == current_user.tenant_id)
        .first()
    )
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    db.delete(campaign)
    db.commit()
    return {"ok": True}
