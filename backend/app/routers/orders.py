import uuid
from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.invoice import Invoice
from app.models.order import Order
from app.models.user import User
from app.schemas.invoice import InvoiceLineItem
from app.schemas.order import OrderCreate, OrderOut, OrderUpdate
from app.services.gst import calculate_gst, generate_invoice_number, generate_order_number

router = APIRouter(prefix="/orders", tags=["orders"])


@router.get("", response_model=list[OrderOut])
def list_orders(
    status: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Order).filter(Order.tenant_id == current_user.tenant_id)
    if status:
        query = query.filter(Order.status == status)
    return query.order_by(Order.created_at.desc()).all()


@router.post("", response_model=OrderOut)
def create_order(
    payload: OrderCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    count = db.query(Order).filter(Order.tenant_id == current_user.tenant_id).count()
    total = payload.total_amount or sum(item.amount for item in payload.items)
    order = Order(
        tenant_id=current_user.tenant_id,
        order_number=generate_order_number(count + 1),
        contact_id=payload.contact_id,
        items=[item.model_dump(mode="json") for item in payload.items],
        total_amount=total,
        status=payload.status,
        delivery_address=payload.delivery_address,
        expected_delivery=payload.expected_delivery,
        notes=payload.notes,
        source=payload.source,
    )
    db.add(order)
    db.commit()
    db.refresh(order)
    return order


@router.put("/{order_id}", response_model=OrderOut)
def update_order(
    order_id: uuid.UUID,
    payload: OrderUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    order = db.query(Order).filter(Order.id == order_id, Order.tenant_id == current_user.tenant_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    data = payload.model_dump(exclude_unset=True)
    if "items" in data and data["items"] is not None:
        data["items"] = data["items"]
    for field, value in data.items():
        setattr(order, field, value)
    db.commit()
    db.refresh(order)
    return order


@router.post("/{order_id}/create-invoice")
def create_invoice_from_order(
    order_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    order = db.query(Order).filter(Order.id == order_id, Order.tenant_id == current_user.tenant_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    items = [
        InvoiceLineItem(
            description=item["name"],
            qty=item["qty"],
            unit_price=item["unit_price"],
            amount=item["amount"],
        ).model_dump(mode="json")
        for item in order.items
    ]
    subtotal = sum(item["amount"] for item in items)
    gst = calculate_gst(subtotal, 18, "intra")
    count = db.query(Invoice).filter(Invoice.tenant_id == current_user.tenant_id).count()

    invoice = Invoice(
        tenant_id=current_user.tenant_id,
        invoice_number=generate_invoice_number(count + 1),
        contact_id=order.contact_id,
        invoice_date=date.today(),
        items=items,
        subtotal=subtotal,
        cgst_amount=gst["cgst"],
        sgst_amount=gst["sgst"],
        total_tax=gst["total"],
        total_amount=subtotal + gst["total"],
        outstanding_amount=subtotal + gst["total"],
    )
    db.add(invoice)
    db.flush()
    order.invoice_id = invoice.id
    db.commit()
    db.refresh(invoice)
    return {"invoice_id": invoice.id, "invoice_number": invoice.invoice_number}
