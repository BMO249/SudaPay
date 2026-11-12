"""Registration OTP.

Rules:
- 6 random digits, valid for 5 minutes, stored only as a bcrypt hash
- single use: a correct code is marked used
- a new request cancels older codes for the same phone
- wait 30 seconds between requests, at most 5 requests in 15 minutes per number
- 5 wrong tries burn the code: the user must request a new one
- the code is "sent" as an SMS that appears in the SMS Simulator inbox
"""
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.config import settings
from app.errors import AppError
from app.messages import t
from app.models import OtpCode, SmsMessage, User
from app.security import create_token, hash_secret, random_digits, verify_secret


def _now() -> datetime:
    return datetime.now(timezone.utc)


def check_window(db: Session, phone: str, kind_filter, now: datetime) -> None:
    """OTP_LIMIT if this number already got OTP_MAX_PER_WINDOW codes of this kind in the window."""
    window = timedelta(minutes=settings.OTP_WINDOW_MINUTES)
    recent = db.scalars(
        select(OtpCode.created_at)
        .where(OtpCode.phone == phone, OtpCode.created_at > now - window, kind_filter)
        .order_by(OtpCode.created_at)
    ).all()
    if len(recent) >= settings.OTP_MAX_PER_WINDOW:
        retry = int((recent[0] + window - now).total_seconds()) + 1
        raise AppError(
            "OTP_LIMIT", "Too many codes for this number. Try again later.", 429, {"retry_after": retry}
        )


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
        select(func.max(OtpCode.created_at)).where(OtpCode.phone == phone, ~OtpCode.code_hash.contains(":"))
    )
    if last_created is not None:
        waited = (now - last_created).total_seconds()
        if waited < settings.OTP_RESEND_SECONDS:
            raise AppError(
                "OTP_TOO_SOON", "Please wait before asking for a new code.", 429,
                {"retry_after": int(settings.OTP_RESEND_SECONDS - waited) + 1},
            )

    # 2. at most 5 codes in 15 minutes for one number
    check_window(db, phone, ~OtpCode.code_hash.contains(":"), now)

    # 3. cancel older codes, create the new one
    db.execute(  # only older SMS codes; email and PIN codes stay
        update(OtpCode).where(OtpCode.phone == phone, OtpCode.used.is_(False), ~OtpCode.code_hash.contains(":"))
        .values(used=True)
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
               ~OtpCode.code_hash.contains(":"))  # SMS codes only (email and PIN codes have a "kind:" prefix)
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
