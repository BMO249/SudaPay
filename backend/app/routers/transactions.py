import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import User
from app.schemas.money import TransactionDetail, TransactionPage
from app.services import transaction_service

router = APIRouter(prefix="/transactions", tags=["transactions"])

TxType = Literal[
    "phone_transfer", "qr_payment", "sms_transfer", "cash_reload",
    "bill_payment", "airtime_topup", "request_payment",
]


@router.get("", response_model=TransactionPage, summary="My transaction history")
def history(
    limit: int = Query(20, ge=1, le=100),
    before: datetime | None = Query(None, description="Load items older than this time (next_before)"),
    type: TxType | None = Query(None),
    direction: Literal["in", "out"] | None = Query(None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items, next_before = transaction_service.list_for_wallet(
        db, user.wallet.wallet_id, limit=limit, before=before, tx_type=type, direction=direction
    )
    return TransactionPage(items=items, next_before=next_before)


@router.get("/{transaction_id}", response_model=TransactionDetail, summary="One transaction (receipt)")
def detail(transaction_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return transaction_service.detail_for_wallet(db, user.wallet.wallet_id, transaction_id)
