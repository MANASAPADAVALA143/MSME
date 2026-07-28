import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.call_log import CallLog
from app.models.tenant import Tenant
from app.models.user import User
from app.schemas.call_log import CallLogOut, CallLogUpdate, VapiWebhookPayload
from app.services.vapi import vapi_service
from app.services.whatsapp import whatsapp_service

router = APIRouter(prefix="/voice", tags=["voice"])


@router.post("/webhook")
def vapi_webhook(payload: VapiWebhookPayload, db: Session = Depends(get_db)):
    call_log = CallLog(
        tenant_id=payload.tenant_id,
        caller_name=payload.caller_name,
        caller_number=payload.caller_number,
        transcript=payload.transcript,
        order_details=payload.order_details,
        callback_time=payload.callback_time,
        product_enquiry=payload.product_enquiry,
        call_duration=payload.call_duration,
    )
    db.add(call_log)

    tenant = db.query(Tenant).filter(Tenant.id == payload.tenant_id).first()
    if tenant and tenant.owner_phone:
        message = f"Missed call from {payload.caller_name or payload.caller_number}: {payload.product_enquiry or payload.order_details or 'see transcript'}"
        whatsapp_service.send_owner_alert(tenant.owner_phone, message)
        call_log.whatsapp_alert_sent = True

    db.commit()
    db.refresh(call_log)
    return {"ok": True, "call_log_id": call_log.id}


@router.get("/call-logs", response_model=list[CallLogOut])
def list_call_logs(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(CallLog)
        .filter(CallLog.tenant_id == current_user.tenant_id)
        .order_by(CallLog.created_at.desc())
        .all()
    )


@router.put("/call-logs/{call_log_id}", response_model=CallLogOut)
def update_call_log(
    call_log_id: uuid.UUID,
    payload: CallLogUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    call_log = (
        db.query(CallLog)
        .filter(CallLog.id == call_log_id, CallLog.tenant_id == current_user.tenant_id)
        .first()
    )
    if not call_log:
        raise HTTPException(status_code=404, detail="Call log not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(call_log, field, value)
    db.commit()
    db.refresh(call_log)
    return call_log


@router.post("/test-call")
def test_call(
    phone_number: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    tenant = db.query(Tenant).filter(Tenant.id == current_user.tenant_id).first()
    if not tenant or not tenant.vapi_assistant_id:
        raise HTTPException(status_code=400, detail="No VAPI assistant configured")
    return vapi_service.trigger_test_call(tenant.vapi_assistant_id, phone_number)
