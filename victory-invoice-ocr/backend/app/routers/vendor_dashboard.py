from fastapi import APIRouter, Depends

from app.core.security import verify_passcode, verify_slug
from app.services import vendor_dashboard

router = APIRouter(
    prefix="/api/{slug}/vendor-dashboard",
    dependencies=[Depends(verify_slug), Depends(verify_passcode)],
)


@router.get("")
def get_vendor_dashboard(slug: str, property: str | None = None, entity: str | None = None):
    return vendor_dashboard.get_vendor_dashboard(property_name=property, entity=entity)
