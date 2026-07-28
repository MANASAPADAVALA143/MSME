from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.tenant import Tenant
from app.models.user import User
from app.schemas.tenant import TenantOut, TenantUpdate
from app.services.vapi import vapi_service
from app.services.whatsapp import whatsapp_service

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("", response_model=TenantOut)
def get_settings_(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    tenant = db.query(Tenant).filter(Tenant.id == current_user.tenant_id).first()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")
    return tenant


@router.put("", response_model=TenantOut)
def update_settings(
    payload: TenantUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    tenant = db.query(Tenant).filter(Tenant.id == current_user.tenant_id).first()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(tenant, field, value)
    db.commit()
    db.refresh(tenant)
    return tenant


@router.post("/test-whatsapp")
def test_whatsapp(
    phone_number: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return whatsapp_service.send_message(phone_number, "This is a test message from Gnanova Biz.")


@router.post("/test-vapi")
def test_vapi(
    phone_number: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    tenant = db.query(Tenant).filter(Tenant.id == current_user.tenant_id).first()
    if not tenant or not tenant.vapi_assistant_id:
        raise HTTPException(status_code=400, detail="No VAPI assistant configured")
    return vapi_service.trigger_test_call(tenant.vapi_assistant_id, phone_number)
