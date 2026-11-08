from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.rate_limit import OTP, OTP_VERIFY, per_ip
from app.schemas.auth import OtpRequestIn, OtpRequestOut, OtpVerifyIn, RegistrationTokenOut
from app.services import otp_service

router = APIRouter(prefix="/auth/otp", tags=["auth"])


@router.post("/request", response_model=OtpRequestOut, summary="Send a 6-digit code to a phone",
             dependencies=[Depends(per_ip(OTP))])
def otp_request(data: OtpRequestIn, db: Session = Depends(get_db)):
    """Step 1 of registration. The code appears in the SMS Simulator inbox."""
    otp_service.request_otp(db, data.phone, data.language)
    return OtpRequestOut(
        message="Code sent. Check the SMS Simulator.",
        expires_in=settings.OTP_VALID_MINUTES * 60,
        resend_in=settings.OTP_RESEND_SECONDS,
    )


@router.post("/verify", response_model=RegistrationTokenOut, summary="Check the 6-digit code",
             dependencies=[Depends(per_ip(OTP_VERIFY))])
def otp_verify(data: OtpVerifyIn, db: Session = Depends(get_db)):
    """Step 2 of registration. Returns a registration token used by POST /auth/register."""
    token = otp_service.verify_otp(db, data.phone, data.code)
    return RegistrationTokenOut(
        registration_token=token, expires_in=settings.REG_TOKEN_MINUTES * 60
    )
