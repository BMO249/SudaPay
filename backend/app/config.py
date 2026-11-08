"""App settings. Secrets come from backend/.env (never committed).

All other values have safe defaults here, so .env only needs the secrets.
See .env.example for the list of variables.
"""
import os
from decimal import Decimal

from dotenv import load_dotenv

load_dotenv()


def _int(name: str, default: int) -> int:
    return int(os.getenv(name, default))


class Settings:
    # --- secrets (required) ---
    DATABASE_URL: str = os.getenv("DATABASE_URL", "")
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

    # --- OTP ---
    OTP_VALID_MINUTES: int = 5
    OTP_RESEND_SECONDS: int = 60
    OTP_MAX_PER_HOUR: int = 5

    # --- lock after wrong tries (PIN, password, OTP) ---
    MAX_WRONG_ATTEMPTS: int = 5
    LOCK_MINUTES: int = 15

    # --- money ---
    WELCOME_BALANCE: Decimal = Decimal(os.getenv("WELCOME_BALANCE", "10000.00"))
    MIN_TRANSFER: Decimal = Decimal("1.00")
    MAX_TRANSFER: Decimal = Decimal("500000.00")

    # --- QR and SMS ---
    QR_TTL_SECONDS: int = 60
    SMS_SHORTCODE: str = os.getenv("SMS_SHORTCODE", "7000")


settings = Settings()

if not settings.DATABASE_URL or not settings.SECRET_KEY:
    raise RuntimeError("DATABASE_URL and SECRET_KEY must be set in backend/.env")
