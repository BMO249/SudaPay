from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.auth import (
    MessageOut, OtpRequestIn, OtpVerifyIn, RegisterIn, RegisterToken,
)
from app.services import auth_service, otp_service

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/otp/request", response_model=MessageOut)
def otp_request(data: OtpRequestIn, db: Session = Depends(get_db)):
    otp_service.request_otp(db, data.phone)
    return MessageOut(message="Code sent. Check the SMS Simulator.")


@router.post("/otp/verify", response_model=RegisterToken)
def otp_verify(data: OtpVerifyIn, db: Session = Depends(get_db)):
    token = auth_service.verify_phone_and_issue_token(db, data.phone, data.code)
    return RegisterToken(registration_token=token)


@router.post("/register", response_model=MessageOut, status_code=status.HTTP_201_CREATED)
def register(data: RegisterIn, db: Session = Depends(get_db)):
    auth_service.register_user(db, data)
    return MessageOut(message="Account created")