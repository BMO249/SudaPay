"""Registration, login, token refresh and PIN check."""
import uuid
from datetime import datetime, timedelta, timezone
from html import escape as html_escape

from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.errors import AppError
from app.messages import money, t
from app.models import MoneyRequest, Notification, OtpCode, SmsMessage, User, Wallet
from app.services import email_service
from app.schemas.auth import RegisterIn
from app.security import (
    DUMMY_HASH, create_token, decode_claims, decode_token, hash_secret, password_stamp, random_digits,
    random_token, verify_secret,
)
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
    if data.kyc_skipped and not settings.ALLOW_KYC_SKIP:
        raise AppError("KYC_REQUIRED", "Take the ID photos and the selfie to finish.", 400)
    if settings.EMAIL_CODE_REQUIRED:
        claims = decode_claims(data.email_token or "", "email")
        if not claims or claims.get("sub") != phone or claims.get("em") != data.email.lower():
            raise AppError("EMAIL_NOT_VERIFIED", "Confirm your email with the code we sent first.", 400)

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
        is_verified=not data.kyc_skipped,
        kyc_status="skipped" if data.kyc_skipped else "verified",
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


# ---------- remembered device: open the app with the PIN ----------
def issue_device_token(user: User) -> tuple[str, int]:
    """Given after a normal login. The phone keeps it and later sends it WITH the PIN."""
    token = create_token(str(user.user_id), "device", settings.DEVICE_TOKEN_DAYS * 24 * 60,
                         extra={"pw": password_stamp(user.password_hash)})
    return token, settings.DEVICE_TOKEN_DAYS * 24 * 3600


def pin_login(db: Session, device_token: str, pin: str) -> User:
    claims = decode_claims(device_token, "device")
    user = None
    if claims:
        try:
            user = db.get(User, uuid.UUID(claims["sub"]))
        except ValueError:
            user = None
    # expired, changed password, deleted account, system account: log in with the password again
    if user is None or user.role in ("system", "biller") or claims.get("pw") != password_stamp(user.password_hash):
        raise AppError("DEVICE_EXPIRED", "Please log in with your password again.", 401)
    check_pin(db, user, pin)  # 5 wrong PINs = locked 15 minutes
    return user


# ---------- delete my account (Google Play and App Store require it) ----------
def delete_account(db: Session, user: User, password: str, pin: str) -> None:
    """Personal data is removed. Money records stay (the law asks to keep them),
    but they no longer show the name or phone number."""
    if user.role != "customer" or user.is_merchant:
        raise AppError("FORBIDDEN", "This account cannot be deleted from the app. Contact SudaPay support.", 403)
    if not verify_secret(password, user.password_hash):
        lockout_service.fail(db, user, "login", "WRONG_PASSWORD", "Your current password is not correct.")
    check_pin(db, user, pin)
    if user.wallet.balance > 0:
        raise AppError("BALANCE_NOT_ZERO", "Send or spend your balance first. Then you can delete the account.")

    old_phone = user.phone_number
    marker = uuid.uuid4().hex[:13]
    user.full_name = "Deleted user"
    user.phone_number = "D" + marker            # unique, never a real number
    user.email = f"deleted-{marker}@deleted.sudapay"
    user.password_hash = hash_secret(random_token())  # nobody can log in again
    user.pin_hash = hash_secret(random_token())
    user.wallet.is_active = False
    db.execute(delete(Notification).where(Notification.user_id == user.user_id))
    db.execute(delete(SmsMessage).where(SmsMessage.phone == old_phone))
    db.execute(delete(OtpCode).where(OtpCode.phone == old_phone))
    db.execute(update(MoneyRequest).where(
        MoneyRequest.status == "pending",
        (MoneyRequest.requester_id == user.user_id) | (MoneyRequest.payer_id == user.user_id),
    ).values(status="cancelled"))
    from app.services import contact_service
    contact_service.forget_user(db, user)  # contacts and favourites, both ways
    db.commit()


# ---------- forgot PIN: password + a code by email (and SudaPay messages) ----------
PIN_CODE_PREFIX = "pin:"   # these rows in otp_codes are PIN reset codes, not registration codes
PIN_CODE_MINUTES = 10


def _mask_email(email: str) -> str:
    name, _, domain = email.partition("@")
    return (name[:1] + "***@" + domain) if domain else "***"


def request_pin_reset(db: Session, user: User, password: str, background=None) -> tuple[bool, str]:
    """Step 1: the password proves the person. A 6-digit code goes to the email and to SudaPay messages."""
    lockout_service.ensure_not_locked(user, "login")
    if not verify_secret(password, user.password_hash):
        lockout_service.fail(db, user, "login", "WRONG_PASSWORD", "Your current password is not correct.")
    lockout_service.record_success(db, user, "login")
    now = datetime.now(timezone.utc)
    last = db.scalar(select(func.max(OtpCode.created_at)).where(
        OtpCode.phone == user.phone_number, OtpCode.code_hash.startswith(PIN_CODE_PREFIX)))
    if last is not None and (now - last).total_seconds() < settings.OTP_RESEND_SECONDS:
        wait = int(settings.OTP_RESEND_SECONDS - (now - last).total_seconds()) + 1
        raise AppError("OTP_TOO_SOON", "Please wait before asking for a new code.", 429, {"retry_after": wait})
    db.execute(update(OtpCode).where(OtpCode.phone == user.phone_number, OtpCode.used.is_(False),
                                     OtpCode.code_hash.startswith(PIN_CODE_PREFIX)).values(used=True))
    code = random_digits(6)
    db.add(OtpCode(phone=user.phone_number, code_hash=PIN_CODE_PREFIX + hash_secret(code),
                   expires_at=now + timedelta(minutes=PIN_CODE_MINUTES)))
    text = t("pin_code_text", user.language, code=code, minutes=PIN_CODE_MINUTES)
    db.add(SmsMessage(phone=user.phone_number, direction="out", body=text))
    db.commit()
    sent = email_service.queue_email(background, user.email, t("pin_code_subject", user.language), text,
                                     f"<p style=\"font-family:Arial,sans-serif;font-size:15px\">{html_escape(text)}</p>",
                                     tag="pin")
    return sent, _mask_email(user.email)


def reset_pin(db: Session, user: User, code: str, new_pin: str) -> None:
    """Step 2: the code proves the email (or phone). Then the new PIN is saved."""
    otp = db.scalar(select(OtpCode).where(
        OtpCode.phone == user.phone_number, OtpCode.used.is_(False), OtpCode.code_hash.startswith(PIN_CODE_PREFIX),
    ).order_by(OtpCode.created_at.desc()).limit(1).with_for_update())
    if otp is None or otp.expires_at <= datetime.now(timezone.utc):
        db.rollback()
        raise AppError("OTP_EXPIRED", "This code has expired. Request a new code.", 400)
    if not verify_secret(code, otp.code_hash.removeprefix(PIN_CODE_PREFIX)):
        otp.attempts += 1
        left = settings.MAX_WRONG_ATTEMPTS - otp.attempts
        if left <= 0:
            otp.used = True  # burn the code
            db.commit()
            raise AppError("OTP_LOCKED", "Too many wrong tries. Request a new code.", 429)
        db.commit()
        raise AppError("OTP_INVALID", "The code is not correct.", 400, {"attempts_left": left})
    otp.used = True
    user.pin_hash = hash_secret(new_pin)
    lockout_service.record_success(db, user, "pin")  # a locked PIN opens again
    _security_notice(db, user, "pin_changed")
    db.commit()
