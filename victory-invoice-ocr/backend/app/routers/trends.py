from fastapi import APIRouter, Depends

from app.core.security import verify_passcode, verify_slug
from app.services import trends_service

router = APIRouter(
    prefix="/api/{slug}/trends",
    dependencies=[Depends(verify_slug), Depends(verify_passcode)],
)


@router.get("")
def get_trends(slug: str, property: str | None = None, entity: str | None = None, period: str | None = None):
    return trends_service.get_trends(property_name=property, entity=entity, period=period)
