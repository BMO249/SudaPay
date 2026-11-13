"""SudaPay API entry point.

Run (from the backend folder):
    .venv\\Scripts\\python.exe -m uvicorn app.main:app --reload
Docs: http://127.0.0.1:8000/docs

All API routes are under /api/v1. A future mobile app keeps working
when we add /api/v2, because old app versions still call /api/v1.
"""
import logging
import uuid

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse
from sqlalchemy import text

from app.config import settings
from app.database import SessionLocal, engine
from app.models import User
from app.security import decode_token
from app.errors import register_error_handlers
from app.routers import (
    admin, auth, bills, contacts, notifications, otp, qr, reload, requests, sms, transactions, transfers,
    users, wallet,
)

_log = logging.getLogger("sudapay")
if not _log.handlers:  # email results etc. appear in the Render log
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("%(levelname)s %(name)s: %(message)s"))
    _log.addHandler(_handler)
    _log.setLevel(logging.INFO)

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


# During maintenance customers get one clear answer. The owner (admin) can still log in and work.
OPEN_IN_MAINTENANCE = ("/app/info", "/auth/login", "/auth/pin-login", "/auth/refresh", "/auth/device")


@app.middleware("http")
async def maintenance(request, call_next):
    path = request.url.path
    if settings.MAINTENANCE_MODE and path.startswith(settings.API_PREFIX):
        if not path.removeprefix(settings.API_PREFIX).startswith(OPEN_IN_MAINTENANCE) and not _is_owner(request):
            return JSONResponse(
                {"error": {"code": "MAINTENANCE", "message": "SudaPay is under maintenance. Please try again soon."}},
                status_code=503, headers={"Retry-After": "600", "Cache-Control": "no-store"},
            )
    return await call_next(request)


def _is_owner(request) -> bool:
    auth = request.headers.get("authorization", "")
    subject = decode_token(auth[7:], "access") if auth.lower().startswith("bearer ") else None
    if subject is None:
        return False
    with SessionLocal() as db:
        try:
            user = db.get(User, uuid.UUID(subject))
        except ValueError:
            return False
        return user is not None and user.role == "admin"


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

for r in (otp, auth, users, contacts, wallet, transfers, transactions, notifications,
          qr, reload, bills, requests, sms, admin):
    app.include_router(r.router, prefix=settings.API_PREFIX)


@app.get(f"{settings.API_PREFIX}/app/info", tags=["health"], summary="Maintenance status and support contact")
def app_info():
    """The app asks this on start: is SudaPay under maintenance, and where to get help."""
    return {"maintenance": settings.MAINTENANCE_MODE, "support_email": settings.SUPPORT_EMAIL or None,
            "allow_kyc_skip": settings.ALLOW_KYC_SKIP, "version": app.version}


@app.get("/", include_in_schema=False)
def root():
    """The API has no home page. Send visitors to the docs."""
    return RedirectResponse("/docs")


@app.get("/health", tags=["health"])
def health():
    with engine.connect() as conn:
        db_ok = conn.execute(text("SELECT 1")).scalar() == 1
    return {"status": "ok", "database": "connected" if db_ok else "error"}
