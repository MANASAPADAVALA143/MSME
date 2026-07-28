from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.routers import (
    analytics,
    auth,
    billing,
    campaigns,
    contacts,
    inventory,
    orders,
    purchase_orders,
    settings as settings_router,
    voice,
)

app = FastAPI(title="Gnanova Biz API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(contacts.router)
app.include_router(inventory.router)
app.include_router(billing.router)
app.include_router(orders.router)
app.include_router(purchase_orders.router)
app.include_router(campaigns.router)
app.include_router(voice.router)
app.include_router(analytics.router)
app.include_router(settings_router.router)


@app.get("/")
def health():
    return {"status": "ok", "service": "gnanova-biz-api"}
