import uuid
from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.contact import Contact
from app.models.invoice import Invoice
from app.models.user import User
from app.schemas.invoice import InvoiceCreate, InvoiceOut, InvoiceUpdate, RecordPaymentRequest
from app.services.gst import calculate_gst, generate_invoice_number
from app.services.whatsapp import whatsapp_service

router = APIRouter(prefix="/invoices", tags=["billing"])


@router.get("", response_model=list[InvoiceOut])
def list_invoices(
    status: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Invoice).filter(Invoice.tenant_id == current_user.tenant_id)
    if status:
        query = query.filter(Invoice.payment_status == status)
    if date_from:
        query = query.filter(Invoice.invoice_date >= date_from)
    if date_to:
        query = query.filter(Invoice.invoice_date <= date_to)
    return query.order_by(Invoice.created_at.desc()).all()


@router.post("", response_model=InvoiceOut)
def create_invoice(
    payload: InvoiceCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    subtotal = sum(item.amount for item in payload.items)
    gst = calculate_gst(subtotal - payload.discount_amount, payload.items[0].gst_rate if payload.items else 0, payload.supply_type)
    total = subtotal - payload.discount_amount + gst["total"]

    count = db.query(Invoice).filter(Invoice.tenant_id == current_user.tenant_id).count()
    invoice = Invoice(
        tenant_id=current_user.tenant_id,
        invoice_number=generate_invoice_number(count + 1),
        contact_id=payload.contact_id,
        invoice_type=payload.invoice_type,
        invoice_date=payload.invoice_date or date.today(),
        due_date=payload.due_date,
        items=[item.model_dump(mode="json") for item in payload.items],
        subtotal=subtotal,
        cgst_amount=gst["cgst"],
        sgst_amount=gst["sgst"],
        igst_amount=gst["igst"],
        total_tax=gst["total"],
        discount_amount=payload.discount_amount,
        total_amount=total,
        outstanding_amount=total,
        payment_mode=payload.payment_mode,
        notes=payload.notes,
    )
    db.add(invoice)

    if payload.contact_id:
        contact = db.query(Contact).filter(Contact.id == payload.contact_id).first()
        if contact:
            contact.total_purchases = (contact.total_purchases or 0) + total
            contact.outstanding_amount = (contact.outstanding_amount or 0) + total
            contact.last_order_date = date.today()

    db.commit()
    db.refresh(invoice)
    return invoice


@router.get("/{invoice_id}", response_model=InvoiceOut)
def get_invoice(
    invoice_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    invoice = (
        db.query(Invoice)
        .filter(Invoice.id == invoice_id, Invoice.tenant_id == current_user.tenant_id)
        .first()
    )
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    return invoice


@router.put("/{invoice_id}", response_model=InvoiceOut)
def update_invoice(
    invoice_id: uuid.UUID,
    payload: InvoiceUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    invoice = (
        db.query(Invoice)
        .filter(Invoice.id == invoice_id, Invoice.tenant_id == current_user.tenant_id)
        .first()
    )
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    data = payload.model_dump(exclude_unset=True)
    if "items" in data and data["items"] is not None:
        data["items"] = [item for item in data["items"]]
    for field, value in data.items():
        setattr(invoice, field, value)
    db.commit()
    db.refresh(invoice)
    return invoice


@router.get("/{invoice_id}/pdf")
def get_invoice_pdf(
    invoice_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """PDF generation happens client-side via jsPDF; this returns the stored
    pdf_url once the client has generated and uploaded it."""
    invoice = (
        db.query(Invoice)
        .filter(Invoice.id == invoice_id, Invoice.tenant_id == current_user.tenant_id)
        .first()
    )
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    return {"invoice_number": invoice.invoice_number, "pdf_url": invoice.pdf_url}


@router.post("/{invoice_id}/send-whatsapp")
def send_invoice_whatsapp(
    invoice_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    invoice = (
        db.query(Invoice)
        .filter(Invoice.id == invoice_id, Invoice.tenant_id == current_user.tenant_id)
        .first()
    )
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    contact = db.query(Contact).filter(Contact.id == invoice.contact_id).first()
    if not contact:
        raise HTTPException(status_code=400, detail="Invoice has no linked contact")
    result = whatsapp_service.send_invoice(contact.mobile, invoice.invoice_number, invoice.pdf_url or "")
    invoice.whatsapp_sent = True
    db.commit()
    return result


@router.post("/{invoice_id}/record-payment", response_model=InvoiceOut)
def record_payment(
    invoice_id: uuid.UUID,
    payload: RecordPaymentRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    invoice = (
        db.query(Invoice)
        .filter(Invoice.id == invoice_id, Invoice.tenant_id == current_user.tenant_id)
        .first()
    )
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    invoice.paid_amount = (invoice.paid_amount or 0) + payload.amount
    invoice.outstanding_amount = max(invoice.total_amount - invoice.paid_amount, 0)
    invoice.payment_status = (
        "Paid" if invoice.outstanding_amount <= 0 else "Partial" if invoice.paid_amount > 0 else "Unpaid"
    )

    if invoice.contact_id:
        contact = db.query(Contact).filter(Contact.id == invoice.contact_id).first()
        if contact:
            contact.total_paid = (contact.total_paid or 0) + payload.amount
            contact.outstanding_amount = max((contact.outstanding_amount or 0) - payload.amount, 0)
            contact.last_payment_date = payload.payment_date or date.today()

    db.commit()
    db.refresh(invoice)
    return invoice
