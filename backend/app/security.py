"""Hashing (password, PIN, OTP) and JWT helpers."""
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt  # PyJWT

from app.config import settings

# bcrypt only uses the first 72 bytes. bcrypt 5 raises an error above that,
# so the password schema limits passwords to 72 bytes.
BCRYPT_MAX_BYTES = 72


# ---------- hashing ----------
def hash_secret(plain: str) -> str:
    salt = bcrypt.gensalt(rounds=settings.BCRYPT_ROUNDS)
    return bcrypt.hashpw(plain.encode("utf-8"), salt).decode("utf-8")


def verify_secret(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except ValueError:
        return False


# A real bcrypt hash of a random value. Used to spend the same time
# when a user does not exist, so attackers cannot find phone numbers by timing.
DUMMY_HASH = hash_secret(secrets.token_hex(8))


# ---------- random codes ----------
def random_digits(length: int) -> str:
    """Secure random string of digits, e.g. an OTP."""
    return "".join(str(secrets.randbelow(10)) for _ in range(length))


def random_token(nbytes: int = 24) -> str:
    """Secure random URL-safe text, e.g. for QR codes."""
    return secrets.token_urlsafe(nbytes)


def same_text(a: str, b: str) -> bool:
    """Compare two strings in constant time."""
    return hmac.compare_digest(a.encode("utf-8"), b.encode("utf-8"))


# ---------- JWT ----------
def create_token(subject: str, purpose: str, minutes: int, extra: dict | None = None) -> str:
    """purpose: 'access' (logged-in user), 'register' / 'reset' (phone verified by OTP)
    or 'device' (this phone may open the app with the PIN)."""
    now = datetime.now(timezone.utc)
    payload = {
        **(extra or {}),
        "sub": subject,
        "purpose": purpose,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=minutes)).timestamp()),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_claims(token: str, purpose: str) -> dict | None:
    """All claims if the token is valid, not expired and has the right purpose."""
    try:
        data = jwt.decode(
            token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM],
            options={"require": ["exp", "sub", "purpose"]},
        )
    except jwt.PyJWTError:  # bad signature, expired, wrong format ...
        return None
    return data if data.get("purpose") == purpose else None


def decode_token(token: str, purpose: str) -> str | None:
    """Return the subject if the token is valid, not expired and has the right purpose."""
    data = decode_claims(token, purpose)
    return data.get("sub") if data else None


def password_stamp(password_hash: str) -> str:
    """A short value that changes when the password changes.
    A remembered device stops working after a password change or account deletion."""
    return hashlib.sha256(password_hash.encode("utf-8")).hexdigest()[:16]
