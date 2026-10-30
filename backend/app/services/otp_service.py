import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_secret, verify_secret
from app.models import OtpCode, SmsMessage


def request_otp(db: Session, phone: str) -> None:
    code = f"{secrets.randbelow(1_000_000):06d}"
    now = datetime.now(timezone.utc)

    # old unused codes for this phone become invalid
    old = db.scalars(
        select(OtpCode).where(OtpCode.phone == phone, OtpCode.used.is_(False))
    ).all()
    for o in old:
        o.used = True

    db.add(OtpCode(
        phone=phone,
        code_hash=hash_secret(code),
        expires_at=now + timedelta(minutes=settings.OTP_VALID_MINUTES),
    ))
    db.add(SmsMessage(
        phone=phone,
        direction="out",
        body=f"SudaPay: your verification code is {code}. It expires in "
             f"{settings.OTP_VALID_MINUTES} minutes. Do not share it.",
    ))
    db.commit()


def verify_otp(db: Session, phone: str, code: str) -> bool:
    now = datetime.now(timezone.utc)
    otp = db.scalars(
        select(OtpCode)
        .where(OtpCode.phone == phone, OtpCode.used.is_(False))
        .order_by(OtpCode.created_at.desc())
    ).first()

    if otp is None or otp.expires_at < now:
        return False
    if not verify_secret(code, otp.code_hash):
        return False

    otp.used = True
    db.commit()
    return True