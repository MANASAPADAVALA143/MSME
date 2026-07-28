import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.product import Product
from app.models.purchase_order import PurchaseOrder
from app.models.user import User
from app.schemas.purchase_order import PurchaseOrderCreate, PurchaseOrderOut, PurchaseOrderUpdate
from app.services.gst import generate_po_number
from app.services.whatsapp import whatsapp_service

router = APIRouter(prefix="/purchase-orders", tags=["purchase_orders"])


@router.get("", response_model=list[PurchaseOrderOut])
def list_purchase_orders(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(PurchaseOrder)
        .filter(PurchaseOrder.tenant_id == current_user.tenant_id)
        .order_by(PurchaseOrder.created_at.desc())
        .all()
    )


@router.post("", response_model=PurchaseOrderOut)
def create_purchase_order(
    payload: PurchaseOrderCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    count = db.query(PurchaseOrder).filter(PurchaseOrder.tenant_id == current_user.tenant_id).count()
    total = payload.total_amount or sum(item.amount for item in payload.items)
    po = PurchaseOrder(
        tenant_id=current_user.tenant_id,
        po_number=generate_po_number(count + 1),
        supplier_name=payload.supplier_name,
        supplier_mobile=payload.supplier_mobile,
        items=[item.model_dump(mode="json") for item in payload.items],
        total_amount=total,
        status=payload.status,
        expected_date=payload.expected_date,
        notes=payload.notes,
    )
    db.add(po)
    db.commit()
    db.refresh(po)
    return po


@router.post("/auto-generate", response_model=PurchaseOrderOut)
def auto_generate_purchase_order(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    low_stock_products = (
        db.query(Product)
        .filter(Product.tenant_id == current_user.tenant_id)
        .all()
    )
    low_stock_products = [p for p in low_stock_products if p.stock_qty <= p.reorder_level]
    if not low_stock_products:
        raise HTTPException(status_code=400, detail="No low-stock items to reorder")

    items = [
        {
            "product_id": str(p.id),
            "name": p.name,
            "qty": float(p.reorder_level) * 2,
            "unit_price": float(p.purchase_price),
            "amount": float(p.purchase_price) * float(p.reorder_level) * 2,
        }
        for p in low_stock_products
    ]
    total = sum(item["amount"] for item in items)
    count = db.query(PurchaseOrder).filter(PurchaseOrder.tenant_id == current_user.tenant_id).count()

    po = PurchaseOrder(
        tenant_id=current_user.tenant_id,
        po_number=generate_po_number(count + 1),
        items=items,
        total_amount=total,
        status="Draft",
        auto_generated=True,
        notes="Auto-generated from low stock items",
    )
    db.add(po)
    db.commit()
    db.refresh(po)
    return po


@router.put("/{po_id}", response_model=PurchaseOrderOut)
def update_purchase_order(
    po_id: uuid.UUID,
    payload: PurchaseOrderUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    po = (
        db.query(PurchaseOrder)
        .filter(PurchaseOrder.id == po_id, PurchaseOrder.tenant_id == current_user.tenant_id)
        .first()
    )
    if not po:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        setattr(po, field, value)
    db.commit()
    db.refresh(po)
    return po


@router.post("/{po_id}/send-supplier")
def send_supplier(
    po_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    po = (
        db.query(PurchaseOrder)
        .filter(PurchaseOrder.id == po_id, PurchaseOrder.tenant_id == current_user.tenant_id)
        .first()
    )
    if not po or not po.supplier_mobile:
        raise HTTPException(status_code=400, detail="Purchase order or supplier mobile missing")
    lines = "\n".join(f"- {item['name']} x {item['qty']}" for item in po.items)
    message = f"Purchase Order {po.po_number}:\n{lines}\nTotal: ₹{po.total_amount:.2f}"
    result = whatsapp_service.send_message(po.supplier_mobile, message)
    po.status = "Sent"
    db.commit()
    return result
