from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import User
from app.rate_limit import LOGIN, OTP, OTP_VERIFY, REGISTER, per_ip
from app.config import settings
from app.schemas.auth import (
    ChangePasswordIn, ChangePinIn, DeleteAccountIn, DeviceTokenOut, DoneOut, EmailLinkIn, ForgotEmailIn,
    ForgotIn, LoginIn, PinIn,
    PinForgotIn, PinForgotOut, PinLoginIn, PinOkOut, PinResetIn, RegisterIn, ResetPasswordIn, ResetTokenOut, ResetVerifyIn, TokenOut,
)
from app.schemas.user import UserOut
from app.services import auth_service, otp_service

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


# ---------- forgot password by email ----------
@router.post("/password/forgot-email", response_model=DoneOut, dependencies=[Depends(per_ip(OTP))],
             summary="Forgot password: send a one-time link by email")
def forgot_email(data: ForgotEmailIn, db: Session = Depends(get_db)):
    """Always the same answer, so nobody can test which emails have an account."""
    otp_service.request_reset_email(db, data.email)
    return DoneOut()


@router.post("/password/email-verify", response_model=ResetTokenOut, dependencies=[Depends(per_ip(OTP_VERIFY))],
             summary="Forgot password: open the link from the email")
def forgot_email_verify(data: EmailLinkIn, db: Session = Depends(get_db)):
    token = otp_service.verify_reset_link(db, data.token)
    return ResetTokenOut(reset_token=token, expires_in=settings.RESET_TOKEN_MINUTES * 60)


# ---------- forgot PIN (logged in): password + code by email ----------
@router.post("/pin/forgot", response_model=PinForgotOut, summary="Forgot PIN 1/2: password, then a code by email")
def pin_forgot(data: PinForgotIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    sent, hint = auth_service.request_pin_reset(db, user, data.password)
    return PinForgotOut(email_sent=sent, email_hint=hint)


@router.post("/pin/reset", response_model=DoneOut, summary="Forgot PIN 2/2: the code + a new PIN")
def pin_reset(data: PinResetIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    auth_service.reset_pin(db, user, data.code, data.new_pin)
    return DoneOut()
