"""Registration OTP.

Rules:
- 6 random digits, valid for 5 minutes, stored only as a bcrypt hash
- single use: a correct code is marked used
- a new request cancels older codes for the same phone
- wait 60 seconds between requests, at most 5 requests per hour
- 5 wrong tries burn the code: the user must request a new one
- the code is "sent" as an SMS that appears in the SMS Simulator inbox
"""
import hashlib
from datetime import datetime, timedelta, timezone
from html import escape as html_escape

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.config import settings
from app.errors import AppError
from app.messages import t
from app.models import OtpCode, SmsMessage, User
from app.security import create_token, hash_secret, random_digits, random_token, verify_secret
from app.services import email_service


def _now() -> datetime:
    return datetime.now(timezone.utc)


def request_otp(db: Session, phone: str, language: str, purpose: str = "register") -> None:
    """purpose 'register': the number must be new. 'reset': the number must have an account."""
    exists = db.scalar(select(User.user_id).where(User.phone_number == phone)) is not None
    if purpose == "register" and exists:
        raise AppError("PHONE_TAKEN", "This phone number already has an account. Please log in.", 409)
    if purpose == "reset" and not exists:
        raise AppError("RECIPIENT_NOT_FOUND", "No SudaPay account uses this phone number.", 404)

    now = _now()

    # 1. wait between two requests
    last_created = db.scalar(
        select(func.max(OtpCode.created_at)).where(OtpCode.phone == phone)
    )
    if last_created is not None:
        waited = (now - last_created).total_seconds()
        if waited < settings.OTP_RESEND_SECONDS:
            raise AppError(
                "OTP_TOO_SOON", "Please wait before asking for a new code.", 429,
                {"retry_after": int(settings.OTP_RESEND_SECONDS - waited) + 1},
            )

    # 2. limit per hour
    hour_ago = now - timedelta(hours=1)
    recent = db.scalars(
        select(OtpCode.created_at)
        .where(OtpCode.phone == phone, OtpCode.created_at > hour_ago)
        .order_by(OtpCode.created_at)
    ).all()
    if len(recent) >= settings.OTP_MAX_PER_HOUR:
        retry = int((recent[0] + timedelta(hours=1) - now).total_seconds()) + 1
        raise AppError(
            "OTP_LIMIT", "Too many codes requested. Try again later.", 429, {"retry_after": retry}
        )

    # 3. cancel older codes, create the new one
    db.execute(
        update(OtpCode).where(OtpCode.phone == phone, OtpCode.used.is_(False)).values(used=True)
    )
    code = random_digits(6)
    db.add(OtpCode(
        phone=phone,
        code_hash=hash_secret(code),
        expires_at=now + timedelta(minutes=settings.OTP_VALID_MINUTES),
    ))
    # The SMS Simulator shows this message. In a real system an SMS gateway sends it.
    db.add(SmsMessage(
        phone=phone,
        direction="out",
        body=t("otp_sms", language, code=code, minutes=settings.OTP_VALID_MINUTES),
    ))
    db.commit()


def verify_otp(db: Session, phone: str, code: str, purpose: str = "register") -> str:
    """Check the code. Returns a short-lived token for this phone ('register' or 'reset')."""
    # FOR UPDATE: two requests at the same time cannot both use the code
    otp = db.scalar(
        select(OtpCode)
        .where(OtpCode.phone == phone, OtpCode.used.is_(False),
               ~OtpCode.code_hash.startswith("pin:"), ~OtpCode.code_hash.startswith("link:"))  # SMS codes only
        .order_by(OtpCode.created_at.desc())
        .limit(1)
        .with_for_update()
    )
    if otp is None:
        db.rollback()
        raise AppError("OTP_NOT_FOUND", "No active code for this number. Request a new code.", 400)

    if otp.expires_at <= _now():
        otp.used = True
        db.commit()
        raise AppError("OTP_EXPIRED", "This code has expired. Request a new code.", 400)

    if not verify_secret(code, otp.code_hash):
        otp.attempts += 1
        left = settings.MAX_WRONG_ATTEMPTS - otp.attempts
        if left <= 0:
            otp.used = True  # burn the code
            db.commit()
            raise AppError("OTP_LOCKED", "Too many wrong tries. Request a new code.", 429)
        db.commit()
        raise AppError("OTP_INVALID", "The code is not correct.", 400, {"attempts_left": left})

    otp.used = True
    db.commit()
    minutes = settings.REG_TOKEN_MINUTES if purpose == "register" else settings.RESET_TOKEN_MINUTES
    return create_token(phone, purpose, minutes)


# ---------- password reset by email ----------
def _link_hash(token: str) -> str:
    # the link has 32 random bytes, so a fast hash is enough; only the hash is stored
    return "link:" + hashlib.sha256(token.encode("utf-8")).hexdigest()


def request_reset_email(db: Session, email: str) -> None:
    """Send a one-time reset link (15 minutes). Says nothing if the email is unknown."""
    user = db.scalar(select(User).where(User.email == email.lower(), User.role.in_(["customer", "agent", "admin"])))
    if user is None:
        return
    now = _now()
    last = db.scalar(select(func.max(OtpCode.created_at)).where(OtpCode.phone == user.phone_number))
    if last is not None and (now - last).total_seconds() < settings.OTP_RESEND_SECONDS:
        return  # one email per minute; the answer looks the same
    db.execute(update(OtpCode).where(OtpCode.phone == user.phone_number, OtpCode.used.is_(False)).values(used=True))
    token = random_token(32)
    db.add(OtpCode(phone=user.phone_number, code_hash=_link_hash(token),
                   expires_at=now + timedelta(minutes=settings.EMAIL_LINK_MINUTES)))
    db.commit()
    link = f"{settings.APP_URL}/reset?t={token}"
    name = user.full_name.split(" ")[0]
    text = t("reset_email_text", user.language, name=name, link=link, minutes=settings.EMAIL_LINK_MINUTES)
    html = (
        f'<div dir="{"rtl" if user.language == "ar" else "ltr"}" style="font-family:Arial,sans-serif;font-size:15px;line-height:1.7">'
        + html_escape(text).replace("\n", "<br>").replace(html_escape(link), f'<a href="{html_escape(link)}">{html_escape(link)}</a>')
        + "</div>"
    )
    email_service.send_email(user.email, t("reset_email_subject", user.language), text, html)


def verify_reset_link(db: Session, token: str) -> str:
    """The link from the email: works once, 15 minutes. Returns a reset token (PIN still needed)."""
    otp = db.scalar(select(OtpCode).where(OtpCode.code_hash == _link_hash(token)).with_for_update())
    if otp is None or otp.used or otp.expires_at <= _now():
        db.rollback()
        raise AppError("LINK_INVALID", "This link has expired or was already used. Ask for a new one.", 400)
    otp.used = True
    db.commit()
    return create_token(otp.phone, "reset", settings.RESET_TOKEN_MINUTES)
