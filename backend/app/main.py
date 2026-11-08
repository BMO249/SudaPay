"""SudaPay API entry point.

Run (from the backend folder):
    .venv\\Scripts\\python.exe -m uvicorn app.main:app --reload
Docs: http://127.0.0.1:8000/docs
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from sqlalchemy import text

from app.config import settings
from app.database import engine
from app.errors import register_error_handlers
from app.routers import auth, otp, users

TAGS = [
    {"name": "health", "description": "Check that the API and database are running."},
    {"name": "auth", "description": "OTP, registration, login, token refresh and PIN."},
    {"name": "users", "description": "The logged-in user's profile and settings."},
]

app = FastAPI(
    title="SudaPay API",
    version="0.1.0",
    description=(
        "Digital wallet for Sudan (final year project). "
        "Balances are demo units in SDG. Money moves between wallets for real "
        "inside one database transaction."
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
app.include_router(otp.router)
app.include_router(auth.router)
app.include_router(users.router)


@app.get("/", include_in_schema=False)
def root():
    """The API has no home page. Send visitors to the docs."""
    return RedirectResponse("/docs")


@app.get("/health", tags=["health"])
def health():
    with engine.connect() as conn:
        db_ok = conn.execute(text("SELECT 1")).scalar() == 1
    return {"status": "ok", "database": "connected" if db_ok else "error"}
