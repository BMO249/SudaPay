"""App settings. Secrets come from backend/.env (never committed).

All other values have safe defaults here, so .env only needs the secrets.
See .env.example for the list of variables.
"""
import os
from decimal import Decimal

from dotenv import load_dotenv

from app.utils.phone import normalize_phone

load_dotenv()


def _int(name: str, default: int) -> int:
    return int(os.getenv(name, default))


def _database_url() -> str:
    """Hosts like Neon give 'postgresql://...' or 'postgres://...'.
    SQLAlchemy needs the driver name: 'postgresql+psycopg://...'."""
    url = os.getenv("DATABASE_URL", "")
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


class Settings:
    # --- secrets (required) ---
    DATABASE_URL: str = _database_url()
    SECRET_KEY: str = os.getenv("SECRET_KEY", "")
    ALGORITHM: str = "HS256"

    # --- environment ---
    ENV: str = os.getenv("ENV", "development")  # development | production
    # comma separated list, e.g. "http://localhost:5173,https://sudapay.vercel.app"
    CORS_ORIGINS: list[str] = [
        o.strip()
        for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
        if o.strip()
    ]

    # --- hashing ---
    # 12 is a good cost for production. Tests use 4 so they run fast.
    BCRYPT_ROUNDS: int = _int("BCRYPT_ROUNDS", 12)

    # --- tokens ---
    # The client logs out after 10 minutes without activity.
    # The server token lives 15 minutes and the client renews it while the user is active.
    ACCESS_TOKEN_MINUTES: int = _int("ACCESS_TOKEN_MINUTES", 15)
    REG_TOKEN_MINUTES: int = 30  # time to finish registration after the OTP step
    RESET_TOKEN_MINUTES: int = 10  # time to choose a new password after the SMS code
    DEVICE_TOKEN_DAYS: int = 90    # a remembered phone opens the app with the PIN only

    # --- OTP ---
    OTP_VALID_MINUTES: int = 5
    OTP_RESEND_SECONDS: int = 30
    # at most OTP_MAX_PER_WINDOW codes for one phone number in OTP_WINDOW_MINUTES (SMS and email codes count apart)
    OTP_MAX_PER_WINDOW: int = 5
    OTP_WINDOW_MINUTES: int = 15

    # --- lock after wrong tries (PIN, password, OTP) ---
    MAX_WRONG_ATTEMPTS: int = 5
    LOCK_MINUTES: int = 15

    # --- money ---
    WELCOME_BALANCE: Decimal = Decimal(os.getenv("WELCOME_BALANCE", "10000.00"))
    MIN_TRANSFER: Decimal = Decimal("1.00")
    MAX_TRANSFER: Decimal = Decimal("500000.00")
    DAILY_SEND_LIMIT: Decimal = Decimal(os.getenv("DAILY_SEND_LIMIT", "1000000.00"))
    NOTE_MAX_LENGTH: int = 140
    # Fee in percent, paid by the merchant on QR payments. 0 in the demo.
    # Example for a real launch: MERCHANT_FEE_PERCENT=1.0
    MERCHANT_FEE_PERCENT: Decimal = Decimal(os.getenv("MERCHANT_FEE_PERCENT", "0"))
    # Sudan time (UTC+2, no daylight saving). Used for the daily limit.
    TIMEZONE_HOURS: int = 2

    # --- rate limits (see app/rate_limit.py). Tests turn them off. ---
    RATE_LIMIT_ENABLED: bool = os.getenv("RATE_LIMIT_ENABLED", "true").lower() == "true"

    # --- API ---
    API_PREFIX: str = "/api/v1"

    # --- QR ---
    STATIC_QR_DAYS: int = 365 * 5     # My QR and shop QR: the same code for years
    QR_AMOUNT_MINUTES: int = 15       # a QR with a fixed amount: one payment, 15 minutes
    PAY_CODE_SECONDS: int = 120       # 'Pay at shop' code: the shop scans it, one payment, 2 minutes

    # --- Cash Reload ---
    VOUCHER_VALID_DAYS: int = 30
    VOUCHER_MIN: Decimal = Decimal("100.00")
    VOUCHER_MAX: Decimal = Decimal("200000.00")

    # --- money requests ---
    REQUEST_VALID_DAYS: int = 7
    MAX_PENDING_REQUESTS: int = 20
    MAX_SPLIT_PEOPLE: int = 10

    # --- SMS ---
    SMS_SHORTCODE: str = os.getenv("SMS_SHORTCODE", "7000")
    # The simulator pages (/sms/inbound without a carrier secret, /sms/inbox).
    # Turn this off for a real launch, where a real SMS gateway calls /sms/inbound.
    SMS_SIMULATOR_ENABLED: bool = os.getenv("SMS_SIMULATOR_ENABLED", "true").lower() == "true"

    # --- maintenance and support ---
    # MAINTENANCE_MODE=true: customers see "SudaPay is under maintenance"; the owner can still log in.
    MAINTENANCE_MODE: bool = os.getenv("MAINTENANCE_MODE", "false").lower() == "true"
    SUPPORT_EMAIL: str = os.getenv("SUPPORT_EMAIL", "")

    # --- email (password reset by email, see app/services/email_service.py) ---
    BREVO_API_KEY: str = os.getenv("BREVO_API_KEY", "")
    EMAIL_FROM: str = os.getenv("EMAIL_FROM", "")
    # the address of the website, used in the link inside the email
    APP_URL: str = os.getenv("APP_URL", "https://suda-pay.vercel.app").rstrip("/")
    EMAIL_CODE_MINUTES: int = 10
    # registration needs a code sent to the email (tests switch it off unless they test it)
    EMAIL_CODE_REQUIRED: bool = os.getenv("EMAIL_CODE_REQUIRED", "true").lower() == "true"

    # --- identity step ---
    # ALLOW_KYC_SKIP=true shows "Skip for now" on the ID photo and selfie steps (for testers
    # without an ID). Set ALLOW_KYC_SKIP=false in Render to make the step required again. The app reads it from /app/info.
    ALLOW_KYC_SKIP: bool = os.getenv("ALLOW_KYC_SKIP", "true").lower() == "true"  # on by default for testers

    # --- owner ---
    # The phone number of the SudaPay owner, e.g. +60123456789. When this number registers
    # (or at the next server start) the account becomes the owner (role admin).
    OWNER_PHONE: str | None = normalize_phone(os.getenv("OWNER_PHONE", "") or "")


settings = Settings()

if not settings.DATABASE_URL or not settings.SECRET_KEY:
    raise RuntimeError("DATABASE_URL and SECRET_KEY must be set in backend/.env")
# A short key can be guessed, and then anyone could make their own login tokens.
if len(settings.SECRET_KEY) < 32 or settings.SECRET_KEY == "change-me":
    raise RuntimeError("SECRET_KEY is too weak. Use at least 32 random characters (see .env.example).")
