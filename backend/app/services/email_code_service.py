"""6-digit codes sent by email.

Kinds:
    regmail   registration: proves the new user owns the email
    pwmail    forgot password: proves the user owns the account email (the PIN is asked too)
(Forgot PIN uses its own code in auth_service, because it also needs the password.)

Rules for every code: 6 random digits, stored only as a bcrypt hash together with a
fingerprint of the email it was sent to, valid 10 minutes, works once, 5 wrong tries
burn it, one new code every 30 seconds, at most 5 codes in 15 minutes per number.

Delivery: the code is saved in SudaPay messages at once (the user never waits for an
email), then the email is sent after the HTTP answer, with 3 tries.

The rows live in otp_codes. Their code_hash starts with "<kind>:" so they never mix
with SMS codes (an SMS code hash is a plain bcrypt hash without ":").
"""
import hashlib
from datetime import datetime, timedelta, timezone
from html import escape as html_escape

from sqlalchemy import func, select, update
from fastapi import BackgroundTasks
from sqlalchemy.orm import Session

from app.config import settings
from app.errors import AppError
from app.messages import t
from app.models import OtpCode, SmsMessage
from app.security import hash_secret, random_digits, verify_secret
from app.services import email_service
from app.services.otp_service import check_window

KINDS = ("regmail", "pwmail")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _email_fp(email: str) -> str:
    return hashlib.sha256(email.strip().lower().encode("utf-8")).hexdigest()[:16]


def _prefix(kind: str, email: str) -> str:
    return f"{kind}:{_email_fp(email)}:"


EMAIL_TAG = "[email] "  # how an email code starts in SudaPay messages


def issue_code(db: Session, *, phone: str, email: str, kind: str, language: str,
               background: BackgroundTasks | None = None) -> bool:
    """Make a new code. Returns True if an email service is set up (the email is on its way)."""
    assert kind in KINDS
    now = _now()
    last = db.scalar(select(func.max(OtpCode.created_at)).where(
        OtpCode.phone == phone, OtpCode.code_hash.startswith(kind + ":")))
    if last is not None and (now - last).total_seconds() < settings.OTP_RESEND_SECONDS:
        wait = int(settings.OTP_RESEND_SECONDS - (now - last).total_seconds()) + 1
        raise AppError("OTP_TOO_SOON", "Please wait before asking for a new code.", 429, {"retry_after": wait})
    check_window(db, phone, OtpCode.code_hash.startswith(kind + ":"), now)
    # older codes of this kind stop working
    db.execute(update(OtpCode).where(OtpCode.phone == phone, OtpCode.used.is_(False),
                                     OtpCode.code_hash.startswith(kind + ":")).values(used=True))
    code = random_digits(6)
    db.add(OtpCode(phone=phone, code_hash=_prefix(kind, email) + hash_secret(code),
                   expires_at=now + timedelta(minutes=settings.EMAIL_CODE_MINUTES)))
    text = t(f"{kind}_text", language, code=code, minutes=settings.EMAIL_CODE_MINUTES)
    html = (f'<div dir="{"rtl" if language == "ar" else "ltr"}" '
            f'style="font-family:Arial,sans-serif;font-size:15px;line-height:1.8">'
            + html_escape(text).replace("\n", "<br>") + "</div>")
    # the same code in SudaPay messages, at the same moment: email is a second channel, never the only one
    db.add(SmsMessage(phone=phone, direction="out", body=EMAIL_TAG + text))
    db.commit()
    return email_service.queue_email(background, email, t(f"{kind}_subject", language), text, html, tag=kind)


def check_code(db: Session, *, phone: str, email: str, kind: str, code: str) -> None:
    """Raise an error unless the code is right. A right code works once."""
    otp = db.scalar(select(OtpCode).where(
        OtpCode.phone == phone, OtpCode.used.is_(False), OtpCode.code_hash.startswith(kind + ":"),
    ).order_by(OtpCode.created_at.desc()).limit(1).with_for_update())
    if otp is None or otp.expires_at <= _now() or not otp.code_hash.startswith(_prefix(kind, email)):
        db.rollback()
        raise AppError("OTP_EXPIRED", "This code has expired. Request a new code.", 400)
    if not verify_secret(code, otp.code_hash[len(_prefix(kind, email)):]):
        otp.attempts += 1
        left = settings.MAX_WRONG_ATTEMPTS - otp.attempts
        if left <= 0:
            otp.used = True
            db.commit()
            raise AppError("OTP_LOCKED", "Too many wrong tries. Request a new code.", 429)
        db.commit()
        raise AppError("OTP_INVALID", "The code is not correct.", 400, {"attempts_left": left})
    otp.used = True
    db.commit()
