"""SudaPay API entry point.

Run (from the backend folder):
    .venv\\Scripts\\python.exe -m uvicorn app.main:app --reload
Docs: http://127.0.0.1:8000/docs

All API routes are under /api/v1. A future mobile app keeps working
when we add /api/v2, because old app versions still call /api/v1.
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from sqlalchemy import text

from app.config import settings
from app.database import engine
from app.errors import register_error_handlers
from app.routers import (
    admin, auth, bills, notifications, otp, qr, reload, requests, sms, transactions, transfers,
    users, wallet,
)

TAGS = [
    {"name": "health", "description": "Check that the API and database are running."},
    {"name": "auth", "description": "OTP, registration, login, token refresh and PIN."},
    {"name": "users", "description": "Profile, settings and recipient lookup."},
    {"name": "wallet", "description": "Balance and dashboard data."},
    {"name": "transfers", "description": "Send money by phone number."},
    {"name": "transactions", "description": "History and receipts."},
    {"name": "notifications", "description": "In-app notifications (bell)."},
    {"name": "qr", "description": "My QR (refreshes every 60 s), scan and pay."},
    {"name": "cash reload", "description": "Add money with cash through an agent voucher."},
    {"name": "bills", "description": "Pay bills and buy airtime."},
    {"name": "requests", "description": "Request money and split bills."},
    {"name": "sms", "description": "SMS Transfer and the SMS Simulator."},
    {"name": "admin", "description": "Owner dashboard (admin role only)."},
]

app = FastAPI(
    title="SudaPay API",
    version="1.0.0",
    description=(
        "Digital wallet for Sudan. Balances are demo units in SDG. "
        "Every payment moves money between wallets inside one database transaction. "
        "Money values are decimal strings, e.g. \"1500.00\"."
    ),
    openapi_tags=TAGS,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_error_handlers(app)


@app.middleware("http")
async def security_headers(request, call_next):
    """Basic browser protections on every API answer."""
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    if request.url.path.startswith(settings.API_PREFIX):
        response.headers["Cache-Control"] = "no-store"  # money data must never be cached
    return response

for r in (otp, auth, users, wallet, transfers, transactions, notifications,
          qr, reload, bills, requests, sms, admin):
    app.include_router(r.router, prefix=settings.API_PREFIX)


@app.get("/", include_in_schema=False)
def root():
    """The API has no home page. Send visitors to the docs."""
    return RedirectResponse("/docs")


@app.get("/health", tags=["health"])
def health():
    with engine.connect() as conn:
        db_ok = conn.execute(text("SELECT 1")).scalar() == 1
    return {"status": "ok", "database": "connected" if db_ok else "error"}
