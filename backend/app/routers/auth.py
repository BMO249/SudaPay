from fastapi import APIRouter, BackgroundTasks, Depends, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import User
from app.rate_limit import LOGIN, OTP, OTP_VERIFY, REGISTER, per_ip
from app.config import settings
from app.schemas.auth import (
    ChangePasswordIn, ChangePinIn, DeleteAccountIn, DeviceTokenOut, DoneOut, EmailCodeVerifyIn, EmailSentOut,
    EmailTokenOut, ForgotEmailIn, RegEmailRequestIn, RegEmailVerifyIn,
    ForgotIn, LoginIn, PinIn,
    PinForgotIn, PinForgotOut, PinLoginIn, PinOkOut, PinResetIn, RegisterIn, ResetPasswordIn, ResetTokenOut, ResetVerifyIn, TokenOut,
)
from app.schemas.user import UserOut
from app.errors import AppError
from app.security import create_token, decode_token
from app.services import auth_service, email_code_service, otp_service

router = APIRouter(prefix="/auth", tags=["auth"])


def _token_out(user: User) -> TokenOut:
    token, expires_in = auth_service.issue_access_token(user)
    return TokenOut(access_token=token, expires_in=expires_in, user=UserOut.model_validate(user))


@router.post(
    "/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED,
    summary="Create the account and wallet (after OTP)", dependencies=[Depends(per_ip(REGISTER))],
)
def register(data: RegisterIn, db: Session = Depends(get_db)):
    """Creates the user and the wallet with the welcome balance, then logs the user in."""
    user = auth_service.register_user(db, data)
    return _token_out(user)


@router.post("/login", response_model=TokenOut, summary="Log in with phone and password",
             dependencies=[Depends(per_ip(LOGIN))])
def login(data: LoginIn, db: Session = Depends(get_db)):
    user = auth_service.login(db, data.phone, data.password)
    return _token_out(user)


@router.post("/refresh", response_model=TokenOut, summary="Get a new token while active")
def refresh(user: User = Depends(get_current_user)):
    """The app calls this while the user is active, so active users stay logged in.
    After 10 minutes without activity the app logs out and stops refreshing."""
    return _token_out(user)


@router.post("/pin/verify", response_model=PinOkOut, summary="Check the 6-digit PIN")
def pin_verify(data: PinIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Locks the PIN for 15 minutes after 5 wrong tries."""
    auth_service.check_pin(db, user, data.pin)
    return PinOkOut()


# ---------- forgot password (3 steps) ----------
@router.post("/password/forgot", response_model=DoneOut, dependencies=[Depends(per_ip(OTP))],
             summary="Forgot password 1/3: send a code by SMS")
def forgot(data: ForgotIn, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.phone_number == data.phone))
    otp_service.request_otp(db, data.phone, user.language if user else "en", purpose="reset")
    return DoneOut()


@router.post("/password/verify", response_model=ResetTokenOut, dependencies=[Depends(per_ip(OTP_VERIFY))],
             summary="Forgot password 2/3: check the code")
def forgot_verify(data: ResetVerifyIn, db: Session = Depends(get_db)):
    token = otp_service.verify_otp(db, data.phone, data.code, purpose="reset")
    return ResetTokenOut(reset_token=token, expires_in=settings.RESET_TOKEN_MINUTES * 60)


@router.post("/password/reset", response_model=DoneOut, dependencies=[Depends(per_ip(LOGIN))],
             summary="Forgot password 3/3: PIN + new password")
def forgot_reset(data: ResetPasswordIn, db: Session = Depends(get_db)):
    """The code proves the phone, the PIN proves the person."""
    auth_service.reset_password(db, data.reset_token, data.pin, data.new_password)
    return DoneOut()


# ---------- change password / PIN (logged in) ----------
@router.post("/password/change", response_model=DoneOut, summary="Change my password")
def change_password(data: ChangePasswordIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    auth_service.change_password(db, user, data.current_password, data.new_password)
    return DoneOut()


@router.post("/pin/change", response_model=DoneOut, summary="Change my PIN")
def change_pin(data: ChangePinIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    auth_service.change_pin(db, user, data.current_pin, data.new_pin)
    return DoneOut()


# ---------- remembered device ----------
@router.post("/device", response_model=DeviceTokenOut, summary="Remember this phone (open later with the PIN)")
def remember_device(user: User = Depends(get_current_user)):
    token, seconds = auth_service.issue_device_token(user)
    return DeviceTokenOut(device_token=token, expires_in=seconds)


@router.post("/pin-login", response_model=TokenOut, dependencies=[Depends(per_ip(LOGIN))],
             summary="Open the app on a remembered phone with the 6-digit PIN")
def pin_login(data: PinLoginIn, db: Session = Depends(get_db)):
    return _token_out(auth_service.pin_login(db, data.device_token, data.pin))


# ---------- delete my account ----------
@router.post("/account/delete", response_model=DoneOut, summary="Delete my account (password + PIN)")
def delete_account(data: DeleteAccountIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    auth_service.delete_account(db, user, data.password, data.pin)
    return DoneOut()


# ---------- forgot password by email (a 6-digit code + the PIN) ----------
@router.post("/password/forgot-email", response_model=DoneOut, dependencies=[Depends(per_ip(OTP))],
             summary="Forgot password: send a 6-digit code to the account email")
def forgot_email(data: ForgotEmailIn, background: BackgroundTasks, db: Session = Depends(get_db)):
    """Always the same answer, so nobody can test which emails have an account."""
    user = db.scalar(select(User).where(User.email == data.email.lower(), User.role.in_(["customer", "agent", "admin"])))
    if user is not None:
        try:
            email_code_service.issue_code(db, phone=user.phone_number, email=user.email, kind="pwmail",
                                          language=user.language, background=background)
        except AppError:
            pass  # one code per minute; the answer looks the same
    return DoneOut()


@router.post("/password/email-verify", response_model=ResetTokenOut, dependencies=[Depends(per_ip(OTP_VERIFY))],
             summary="Forgot password: check the code from the email")
def forgot_email_verify(data: EmailCodeVerifyIn, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    if user is None:
        raise AppError("OTP_EXPIRED", "This code has expired. Request a new code.", 400)
    email_code_service.check_code(db, phone=user.phone_number, email=user.email, kind="pwmail", code=data.code)
    token = create_token(user.phone_number, "reset", settings.RESET_TOKEN_MINUTES)
    return ResetTokenOut(reset_token=token, expires_in=settings.RESET_TOKEN_MINUTES * 60)


# ---------- registration: confirm the email with a code ----------
def _reg_phone(token: str) -> str:
    phone = decode_token(token, "register")
    if phone is None:
        raise AppError("REGISTRATION_EXPIRED", "Your phone check has expired. Please verify your phone again.", 401)
    return phone


@router.post("/email/request", response_model=EmailSentOut, dependencies=[Depends(per_ip(OTP))],
             summary="Registration: send a 6-digit code to the email")
def reg_email_request(data: RegEmailRequestIn, background: BackgroundTasks, db: Session = Depends(get_db)):
    phone = _reg_phone(data.registration_token)
    if db.scalar(select(User.user_id).where(User.email == data.email.lower())):
        raise AppError("EMAIL_TAKEN", "This email is already used by another account.", 409)
    sent = email_code_service.issue_code(db, phone=phone, email=data.email, kind="regmail", language=data.language,
                                         background=background)
    return EmailSentOut(email_sent=sent, expires_in=settings.EMAIL_CODE_MINUTES * 60)


@router.post("/email/verify", response_model=EmailTokenOut, dependencies=[Depends(per_ip(OTP_VERIFY))],
             summary="Registration: check the email code")
def reg_email_verify(data: RegEmailVerifyIn, db: Session = Depends(get_db)):
    phone = _reg_phone(data.registration_token)
    email_code_service.check_code(db, phone=phone, email=data.email, kind="regmail", code=data.code)
    token = create_token(phone, "email", settings.REG_TOKEN_MINUTES, extra={"em": data.email.lower()})
    return EmailTokenOut(email_token=token, expires_in=settings.REG_TOKEN_MINUTES * 60)


# ---------- forgot PIN (logged in): password + code by email ----------
@router.post("/pin/forgot", response_model=PinForgotOut, summary="Forgot PIN 1/2: password, then a code by email")
def pin_forgot(data: PinForgotIn, background: BackgroundTasks, user: User = Depends(get_current_user),
               db: Session = Depends(get_db)):
    sent, hint = auth_service.request_pin_reset(db, user, data.password, background)
    return PinForgotOut(email_sent=sent, email_hint=hint)


@router.post("/pin/reset", response_model=DoneOut, summary="Forgot PIN 2/2: the code + a new PIN")
def pin_reset(data: PinResetIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    auth_service.reset_pin(db, user, data.code, data.new_pin)
    return DoneOut()
