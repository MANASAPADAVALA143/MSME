from fastapi import APIRouter, Depends

from app.core.security import verify_passcode, verify_slug
from app.services import bank_service
from app.services.ap_quality import compute_ap_process_quality
from app.services.store import store

router = APIRouter(
    prefix="/api/{slug}/dashboard",
    dependencies=[Depends(verify_slug), Depends(verify_passcode)],
)


@router.get("")
def get_dashboard(slug: str, property: str | None = None, entity: str | None = None):
    invoices = store.all()
    invoice_summary = {
        "total_processed": len(invoices),
        "needs_review": sum(1 for i in invoices if i.status == "review"),
        "confirmed": sum(1 for i in invoices if i.status == "confirmed"),
        "failed": sum(1 for i in invoices if i.status == "failed"),
        "total_confirmed_value": round(sum(i.total_amount or 0 for i in invoices if i.status == "confirmed"), 2),
    }

    return {
        "invoice_processing": invoice_summary,
        "bank_categorization": bank_service.dashboard_kpis(property_name=property, entity=entity),
        "ap_process_quality": compute_ap_process_quality(),
    }
