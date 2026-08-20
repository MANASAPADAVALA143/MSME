import hmac

from fastapi import Header, HTTPException, Path

from app.core.config import settings


def verify_slug(slug: str = Path(...)) -> None:
    if not settings.app_url_slug or not hmac.compare_digest(slug, settings.app_url_slug):
        # 404, not 403 — don't confirm to a scanner that a slug-gated app exists here
        raise HTTPException(status_code=404, detail="Not found")


def verify_passcode(x_app_passcode: str = Header(default="")) -> None:
    if not settings.app_passcode or not hmac.compare_digest(x_app_passcode, settings.app_passcode):
        raise HTTPException(status_code=401, detail="Invalid passcode")
