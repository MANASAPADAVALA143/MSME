"""Seed demo data: run with `python -m app.seed_data`."""
from datetime import date, timedelta

from app.core.auth import hash_password
from app.core.database import Base, SessionLocal, engine
from app.models.contact import Contact
from app.models.invoice import Invoice
from app.models.product import Product
from app.models.tenant import Tenant
from app.models.user import User


def seed():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if db.query(Tenant).count() > 0:
            print("Data already seeded, skipping.")
            return

        # --- Paints wholesale tenant ---
        paints = Tenant(
            business_name="Abhishek Paints",
            industry="paints_wholesale",
            owner_name="Abhishek Reddy",
            owner_phone="+919888469888",
            gstin="36ABCDE1234F1Z5",
            city="Hyderabad",
            state="Telangana",
        )
        db.add(paints)
        db.flush()

        db.add(
            User(
                tenant_id=paints.id,
                name="Abhishek Reddy",
                email="owner@abhishekpaints.com",
                password_hash=hash_password("demo1234"),
                role="Owner",
            )
        )

        dealers = [
            Contact(
                tenant_id=paints.id,
                name="Ramesh Hardware",
                mobile="+919000000001",
                city="Hyderabad",
                contact_type="dealer",
                outstanding_amount=45000,
                last_order_date=date.today() - timedelta(days=5),
                total_purchases=210000,
                total_paid=165000,
            ),
            Contact(
                tenant_id=paints.id,
                name="Krishna Paints",
                mobile="+919000000002",
                city="Vijayawada",
                contact_type="dealer",
                outstanding_amount=12000,
                last_order_date=date.today() - timedelta(days=12),
                total_purchases=98000,
                total_paid=86000,
            ),
            Contact(
                tenant_id=paints.id,
                name="Suresh Traders",
                mobile="+919000000003",
                city="Guntur",
                contact_type="dealer",
                outstanding_amount=0,
                last_order_date=date.today() - timedelta(days=2),
                total_purchases=150000,
                total_paid=150000,
            ),
            Contact(
                tenant_id=paints.id,
                name="Amul Distributors",
                mobile="+919000000004",
                city="Secunderabad",
                contact_type="dealer",
                outstanding_amount=28000,
                last_order_date=date.today() - timedelta(days=70),
                total_purchases=175000,
                total_paid=147000,
            ),
        ]
        db.add_all(dealers)

        products = [
            Product(tenant_id=paints.id, name="Asian Paints Apex", category="Exterior", unit="litre",
                    purchase_price=180, selling_price=240, dealer_price=210, stock_qty=500, reorder_level=100, gst_rate=18),
            Product(tenant_id=paints.id, name="Berger WeatherCoat", category="Exterior", unit="litre",
                    purchase_price=170, selling_price=230, dealer_price=200, stock_qty=15, reorder_level=200, gst_rate=18),
            Product(tenant_id=paints.id, name="Nerolac Impressions", category="Interior", unit="litre",
                    purchase_price=160, selling_price=220, dealer_price=195, stock_qty=300, reorder_level=80, gst_rate=18),
            Product(tenant_id=paints.id, name="Dulux Weathershield", category="Exterior", unit="litre",
                    purchase_price=175, selling_price=235, dealer_price=205, stock_qty=8, reorder_level=150, gst_rate=18),
            Product(tenant_id=paints.id, name="White Cement", category="Supplies", unit="bag",
                    purchase_price=350, selling_price=420, dealer_price=390, stock_qty=50, reorder_level=15, gst_rate=28),
        ]
        db.add_all(products)
        db.flush()

        db.add_all([
            Invoice(tenant_id=paints.id, invoice_number="INV-2026-047", contact_id=dealers[0].id,
                    invoice_date=date.today() - timedelta(days=40), items=[], subtotal=45000,
                    total_amount=45000, outstanding_amount=45000, payment_status="Overdue"),
            Invoice(tenant_id=paints.id, invoice_number="INV-2026-048", contact_id=dealers[3].id,
                    invoice_date=date.today() - timedelta(days=10), items=[], subtotal=28000,
                    total_amount=28000, paid_amount=28000, outstanding_amount=0, payment_status="Paid"),
            Invoice(tenant_id=paints.id, invoice_number="INV-2026-049", contact_id=dealers[1].id,
                    invoice_date=date.today() - timedelta(days=3), items=[], subtotal=12500,
                    total_amount=12500, outstanding_amount=12500, payment_status="Unpaid"),
        ])

        # --- Organic food tenant ---
        organic = Tenant(
            business_name="Godavari Organic",
            industry="organic_food",
            owner_name="Lakshmi Devi",
            owner_phone="+919888469889",
            city="Rajahmundry",
            state="Andhra Pradesh",
        )
        db.add(organic)
        db.flush()

        db.add(
            User(
                tenant_id=organic.id,
                name="Lakshmi Devi",
                email="owner@godavariorganic.com",
                password_hash=hash_password("demo1234"),
                role="Owner",
            )
        )

        db.add_all([
            Contact(tenant_id=organic.id, name="Ramesh Kumar", mobile="+919000000011",
                    contact_type="customer", status="Active", last_order_date=date.today() - timedelta(days=3)),
            Contact(tenant_id=organic.id, name="Priya Sharma", mobile="+919000000012",
                    contact_type="customer", status="Inactive", last_order_date=date.today() - timedelta(days=68)),
            Contact(tenant_id=organic.id, name="Kavitha Rao", mobile="+919000000013",
                    contact_type="customer", status="Active", last_order_date=date.today() - timedelta(days=1)),
        ])

        db.add_all([
            Product(tenant_id=organic.id, name="Organic Rice", category="Grains", unit="kg",
                    purchase_price=45, selling_price=65, stock_qty=200, reorder_level=50, gst_rate=0),
            Product(tenant_id=organic.id, name="Wheat Flour", category="Grains", unit="kg",
                    purchase_price=30, selling_price=45, stock_qty=8, reorder_level=50, gst_rate=0),
            Product(tenant_id=organic.id, name="Millets", category="Grains", unit="kg",
                    purchase_price=55, selling_price=80, stock_qty=80, reorder_level=20, gst_rate=0),
            Product(tenant_id=organic.id, name="Organic Dal", category="Pulses", unit="kg",
                    purchase_price=90, selling_price=130, stock_qty=5, reorder_level=30, gst_rate=5),
        ])

        db.commit()
        print("Seed data created for tenants: Abhishek Paints, Godavari Organic")
        print("Demo logins: owner@abhishekpaints.com / demo1234, owner@godavariorganic.com / demo1234")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
