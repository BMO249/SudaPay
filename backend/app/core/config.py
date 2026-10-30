import os
from dotenv import load_dotenv

load_dotenv()


class Settings:
    DATABASE_URL: str = os.getenv("DATABASE_URL", "")
    SECRET_KEY: str = os.getenv("SECRET_KEY", "")
    ALGORITHM: str = "HS256"

    ACCESS_TOKEN_MINUTES: int = 10
    OTP_VALID_MINUTES: int = 5
    REG_TOKEN_MINUTES: int = 10
    WELCOME_BALANCE: int = 10000
    SMS_SHORTCODE: str = os.getenv("SMS_SHORTCODE", "7000")


settings = Settings()

if not settings.DATABASE_URL or not settings.SECRET_KEY:
    raise RuntimeError("DATABASE_URL and SECRET_KEY must be set in .env")