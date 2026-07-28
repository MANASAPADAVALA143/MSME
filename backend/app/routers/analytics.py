from datetime import date, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.call_log import CallLog
from app.models.contact import Contact
from app.models.invoice import Invoice
from app.models.order import Order
from app.models.product import Product
from app.models.user import User

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/summary")
def summary(
    period: str = "month",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    tenant_id = current_user.tenant_id
    today = date.today()
    month_start = today.replace(day=1)

    revenue_month = (
        db.query(func.coalesce(func.sum(Invoice.total_amount), 0))
        .filter(Invoice.tenant_id == tenant_id, Invoice.invoice_date >= month_start)
        .scalar()
    )
    outstanding = (
        db.query(func.coalesce(func.sum(Contact.outstanding_amount), 0))
        .filter(Contact.tenant_id == tenant_id)
        .scalar()
    )
    orders_today = (
        db.query(func.count(Order.id))
        .filter(Order.tenant_id == tenant_id, func.date(Order.created_at) == today)
        .scalar()
    )
    total_contacts = db.query(func.count(Contact.id)).filter(Contact.tenant_id == tenant_id).scalar()
    missed_calls = (
        db.query(func.count(CallLog.id))
        .filter(CallLog.tenant_id == tenant_id, CallLog.status == "Pending")
        .scalar()
    )
    products = db.query(Product).filter(Product.tenant_id == tenant_id).all()
    low_stock_items = [p for p in products if p.stock_qty <= p.reorder_level]
    inactive_cutoff = today - timedelta(days=60)
    inactive_contacts = (
        db.query(func.count(Contact.id))
        .filter(
            Contact.tenant_id == tenant_id,
            (Contact.last_order_date == None) | (Contact.last_order_date < inactive_cutoff),  # noqa: E711
        )
        .scalar()
    )

    return {
        "total_contacts": total_contacts,
        "revenue_month": float(revenue_month or 0),
        "outstanding_dues": float(outstanding or 0),
        "orders_today": orders_today,
        "missed_calls": missed_calls,
        "low_stock_items": len(low_stock_items),
        "low_stock_names": [p.name for p in low_stock_items],
        "inactive_contacts": inactive_contacts,
    }


@router.get("/revenue")
def revenue(
    months: int = 6,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    tenant_id = current_user.tenant_id
    today = date.today()
    result = []
    for i in range(months - 1, -1, -1):
        month_date = (today.replace(day=1) - timedelta(days=1)) if i > 0 else today
        target_month = today.month - i
        target_year = today.year
        while target_month <= 0:
            target_month += 12
            target_year -= 1
        month_revenue = (
            db.query(func.coalesce(func.sum(Invoice.total_amount), 0))
            .filter(
                Invoice.tenant_id == tenant_id,
                func.extract("month", Invoice.invoice_date) == target_month,
                func.extract("year", Invoice.invoice_date) == target_year,
            )
            .scalar()
        )
        result.append({"month": f"{target_year}-{target_month:02d}", "revenue": float(month_revenue or 0)})
    return result


@router.get("/top-products")
def top_products(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    invoices = db.query(Invoice).filter(Invoice.tenant_id == current_user.tenant_id).all()
    tally: dict[str, float] = {}
    for invoice in invoices:
        for item in invoice.items:
            name = item.get("description", "Unknown")
            tally[name] = tally.get(name, 0) + float(item.get("amount", 0))
    ranked = sorted(tally.items(), key=lambda kv: kv[1], reverse=True)[:5]
    return [{"name": name, "amount": amount} for name, amount in ranked]


@router.get("/contact-stats")
def contact_stats(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    tenant_id = current_user.tenant_id
    active = db.query(func.count(Contact.id)).filter(Contact.tenant_id == tenant_id, Contact.status == "Active").scalar()
    inactive = db.query(func.count(Contact.id)).filter(Contact.tenant_id == tenant_id, Contact.status == "Inactive").scalar()
    blocked = db.query(func.count(Contact.id)).filter(Contact.tenant_id == tenant_id, Contact.status == "Blocked").scalar()
    return {"active": active, "inactive": inactive, "blocked": blocked}
