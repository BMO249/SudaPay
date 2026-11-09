import uuid

from fastapi import APIRouter, Depends, Query
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.deps import bearer
from app.errors import AppError
from app.models import User
from app.rate_limit import SMS_IN, SMS_INBOX, per_ip
from app.security import decode_token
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
def inbox(
    phone: str = Query(..., description="e.g. 0912345678"),
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
):
    """Who sees what (messages are private):
    - logged in: only the messages of your own number
    - not logged in, number without an account: everything (registration codes)
    - not logged in, number with an account: only codes of the last 10 minutes"""
    normalized = normalize_phone(phone)
    if normalized is None:
        raise AppError("INVALID_PHONE", "Enter a valid mobile number, for example 0912345678 or +60123456789.")
    subject = decode_token(creds.credentials, "access") if creds else None
    if subject is not None:
        me = db.get(User, uuid.UUID(subject))
        if me is None or me.phone_number != normalized:
            raise AppError("FORBIDDEN", "You can only open the messages of your own number.", 403)
        return sms_service.inbox(db, normalized)
    has_account = db.scalar(select(User.user_id).where(User.phone_number == normalized)) is not None
    return sms_service.inbox(db, normalized, codes_only=has_account)


@router.get("/shortcode", summary="The SudaPay shortcode number")
def shortcode():
    return {"shortcode": settings.SMS_SHORTCODE}
