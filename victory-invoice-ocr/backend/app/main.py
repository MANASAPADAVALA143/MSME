import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.core.config import settings
from app.db import init_db
from app.limiter import limiter
from app.routers import bank, ceo, dashboard, invoices, trends, vendor_dashboard
from app.services.categorization import seed_default_rules

logging.basicConfig(level=logging.INFO)

app = FastAPI(title="Victory Construction Dashboard", docs_url=None, redoc_url=None)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["Content-Type", "X-App-Passcode"],
)


@app.on_event("startup")
def on_startup():
    init_db()
    seed_default_rules()


app.include_router(invoices.router)
app.include_router(bank.router)
app.include_router(dashboard.router)
app.include_router(trends.router)
app.include_router(ceo.router)
app.include_router(vendor_dashboard.router)


@app.get("/healthz")
def healthz():
    return {"ok": True}
