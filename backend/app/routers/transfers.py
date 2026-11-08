from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import User
from app.schemas.money import PhoneTransferIn, RecentRecipient, TransactionDetail
from app.services import transaction_service, transfer_service

router = APIRouter(prefix="/transfers", tags=["transfers"])


@router.post(
    "/phone", response_model=TransactionDetail, status_code=status.HTTP_201_CREATED,
    summary="Send money to a phone number",
)
def send_by_phone(data: PhoneTransferIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Checks the PIN, then moves the money in one database transaction.
    Returns the receipt. Send a unique client_ref so a retry cannot pay twice."""
    tx = transfer_service.send_to_phone(
        db, user, phone=data.phone, amount=data.amount, pin=data.pin,
        note=data.note, client_ref=data.client_ref,
    )
    return transaction_service.detail_for_wallet(db, user.wallet.wallet_id, tx.transaction_id)


@router.get("/recent-recipients", response_model=list[RecentRecipient], summary="People I sent to recently")
def recent(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return transaction_service.recent_recipients(db, user.wallet.wallet_id)
