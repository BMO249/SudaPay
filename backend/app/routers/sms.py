from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.errors import AppError
from app.rate_limit import SMS_IN, SMS_INBOX, per_ip
from app.schemas.features import SmsInboundIn, SmsOut, SmsReplyOut
from app.services import sms_service
from app.utils.phone import normalize_phone

router = APIRouter(prefix="/sms", tags=["sms"])


def simulator_on() -> None:
    if not settings.SMS_SIMULATOR_ENABLED:
        raise AppError("NOT_FOUND", "Not found.", 404)


@router.post("/inbound", response_model=SmsReplyOut, dependencies=[Depends(simulator_on), Depends(per_ip(SMS_IN))],
             summary="A phone sends an SMS to the SudaPay shortcode")
def inbound(data: SmsInboundIn, db: Session = Depends(get_db)):
    """Commands: SEND <amount> <phone> <PIN>, BAL <PIN>, HELP.
    In a real launch the SMS gateway of the mobile operator calls this endpoint."""
    return SmsReplyOut(reply=sms_service.handle_inbound(db, data.from_phone, data.body))


@router.get("/inbox", response_model=list[SmsOut], dependencies=[Depends(simulator_on), Depends(per_ip(SMS_INBOX))],
            summary="SMS Simulator: all messages of one phone")
def inbox(phone: str = Query(..., description="e.g. 0912345678"), db: Session = Depends(get_db)):
    """Shows OTP codes, replies and received-money messages. Simulator only."""
    normalized = normalize_phone(phone)
    if normalized is None:
        raise AppError("INVALID_PHONE", "Enter a valid mobile number, for example 0912345678 or +60123456789.")
    return sms_service.inbox(db, normalized)


@router.get("/shortcode", summary="The SudaPay shortcode number")
def shortcode():
    return {"shortcode": settings.SMS_SHORTCODE}
