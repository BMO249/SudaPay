from datetime import date

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import create_token, decode_token, hash_secret
from app.models import User, Wallet
from app.schemas.auth import RegisterIn
from app.services import otp_service


def verify_phone_and_issue_token(db: Session, phone: str, code: str) -> str:
    if not otp_service.verify_otp(db, phone, code):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid or expired code")
    return create_token(phone, "register", settings.REG_TOKEN_MINUTES)


def register_user(db: Session, data: RegisterIn) -> User:
    phone = decode_token(data.registration_token, "register")
    if phone is None:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Phone not verified or registration token expired",
        )

    today = date.today()
    age = today.year - data.date_of_birth.year - (
        (today.month, today.day) < (data.date_of_birth.month, data.date_of_birth.day)
    )
    if age < 18:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You must be at least 18 years old")

    exists = db.scalar(
        select(User).where((User.phone_number == phone) | (User.email == data.email))
    )
    if exists:
        raise HTTPException(status.HTTP_409_CONFLICT, "Phone or email already registered")

    user = User(
        phone_number=phone,
        full_name=data.full_name.strip(),
        email=data.email.lower(),
        date_of_birth=data.date_of_birth,
        nationality=data.nationality,
        id_type=data.id_type,
        password_hash=hash_secret(data.password),
        pin_hash=hash_secret(data.pin),
        language=data.language,
        is_verified=True,  # identity check is simulated
    )
    db.add(user)
    db.flush()  # get user.user_id
    db.add(Wallet(user_id=user.user_id, balance=settings.WELCOME_BALANCE))

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Phone or email already registered")

    db.refresh(user)
    return user