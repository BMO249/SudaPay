"""Registration, login, token refresh and PIN check."""
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.errors import AppError
from app.messages import money, t
from app.models import SmsMessage, User, Wallet
from app.schemas.auth import RegisterIn
from app.security import DUMMY_HASH, create_token, decode_token, hash_secret, verify_secret
from app.services import lockout_service
from app.services.notification_service import notify


def issue_access_token(user: User) -> tuple[str, int]:
    """Returns (token, seconds until it expires)."""
    token = create_token(str(user.user_id), "access", settings.ACCESS_TOKEN_MINUTES)
    return token, settings.ACCESS_TOKEN_MINUTES * 60


# ---------- register ----------
def register_user(db: Session, data: RegisterIn) -> User:
    # The registration token proves this phone passed the OTP step.
    phone = decode_token(data.registration_token, "register")
    if phone is None:
        raise AppError(
            "REGISTRATION_EXPIRED",
            "Your phone check has expired. Please verify your phone again.", 401,
        )

    if db.scalar(select(User.user_id).where(User.phone_number == phone)):
        raise AppError("PHONE_TAKEN", "This phone number already has an account. Please log in.", 409)
    if db.scalar(select(User.user_id).where(User.email == data.email)):
        raise AppError("EMAIL_TAKEN", "This email is already used by another account.", 409)

    user = User(
        phone_number=phone,
        full_name=data.full_name,
        email=data.email,
        date_of_birth=data.date_of_birth,
        nationality=data.nationality,
        id_type=data.id_type,
        password_hash=hash_secret(data.password),
        pin_hash=hash_secret(data.pin),
        language=data.language,
        # Identity check is SIMULATED: the ID photos and selfie are checked in the
        # browser only and never sent or stored. See docs/security-limitations.md.
        is_verified=True,
        # the owner's number is set on the server (OWNER_PHONE), never from the website
        role="admin" if settings.OWNER_PHONE and phone == settings.OWNER_PHONE else "customer",
    )
    db.add(user)
    db.flush()  # creates user.user_id

    # Demo money: every new verified user gets a welcome balance.
    db.add(Wallet(user_id=user.user_id, balance=settings.WELCOME_BALANCE))
    first_name = user.full_name.split(" ")[0]
    notify(db, user, "welcome_notification", name=first_name, amount=money(settings.WELCOME_BALANCE))
    db.add(SmsMessage(
        phone=phone, direction="out",
        body=t("welcome_sms", user.language, name=first_name, shortcode=settings.SMS_SHORTCODE),
    ))

    try:
        db.commit()
    except IntegrityError:  # two requests at the same moment with the same phone/email
        db.rollback()
        raise AppError("PHONE_OR_EMAIL_TAKEN", "This phone or email already has an account.", 409)

    db.refresh(user)
    return user


# ---------- login ----------
def login(db: Session, phone: str, password: str) -> User:
    user = db.scalar(select(User).where(User.phone_number == phone))

    if user is None:
        verify_secret(password, DUMMY_HASH)  # same time as a real check
        raise AppError("INVALID_CREDENTIALS", "Phone number or password is not correct.", 401)

    lockout_service.ensure_not_locked(user, "login")

    if not verify_secret(password, user.password_hash):
        lockout_service.fail(
            db, user, "login", "INVALID_CREDENTIALS", "Phone number or password is not correct."
        )

    lockout_service.record_success(db, user, "login")
    db.commit()
    return user


# ---------- PIN ----------
def check_pin(db: Session, user: User, pin: str) -> None:
    """Raise an error if the PIN is wrong or locked. Used before every payment."""
    lockout_service.ensure_not_locked(user, "pin")

    if not verify_secret(pin, user.pin_hash):
        lockout_service.fail(db, user, "pin", "PIN_INVALID", "The PIN is not correct.")

    lockout_service.record_success(db, user, "pin")
    db.commit()


# ---------- forgot password / change password / change PIN ----------
def _security_notice(db: Session, user: User, key: str) -> None:
    """Tell the owner of the account by SMS and in the app, so a stranger cannot do it quietly."""
    notify(db, user, key)
    db.add(SmsMessage(phone=user.phone_number, direction="out", body=t(key, user.language)))


def reset_password(db: Session, reset_token: str, pin: str, new_password: str) -> None:
    phone = decode_token(reset_token, "reset")
    if phone is None:
        raise AppError("REG_TOKEN_INVALID", "Your phone check has expired. Please start again.", 401)
    user = db.scalar(select(User).where(User.phone_number == phone))
    if user is None:
        raise AppError("RECIPIENT_NOT_FOUND", "No SudaPay account uses this phone number.", 404)
    check_pin(db, user, pin)  # wrong PIN 5 times = locked 15 minutes
    user.password_hash = hash_secret(new_password)
    lockout_service.record_success(db, user, "login")  # a locked login opens again
    _security_notice(db, user, "password_changed")
    db.commit()


def change_password(db: Session, user: User, current_password: str, new_password: str) -> None:
    lockout_service.ensure_not_locked(user, "login")
    if not verify_secret(current_password, user.password_hash):
        lockout_service.fail(db, user, "login", "WRONG_PASSWORD", "Your current password is not correct.")
    lockout_service.record_success(db, user, "login")
    user.password_hash = hash_secret(new_password)
    _security_notice(db, user, "password_changed")
    db.commit()


def change_pin(db: Session, user: User, current_pin: str, new_pin: str) -> None:
    check_pin(db, user, current_pin)
    if current_pin == new_pin:
        raise AppError("PIN_SAME", "The new PIN must be different from the current one.")
    user.pin_hash = hash_secret(new_pin)
    _security_notice(db, user, "pin_changed")
    db.commit()
