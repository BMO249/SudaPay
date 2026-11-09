from datetime import datetime, timezone

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import QRCode, User
from app.config import settings
from app.schemas.features import (
    CollectIn, MyQrIn, PayCodeIn, PayCodeOut, QrOut, QrPayIn, QrResolveIn, QrResolveOut,
)
from app.schemas.money import TransactionDetail
from app.services import qr_service, transaction_service

router = APIRouter(prefix="/qr", tags=["qr"])


def _out(qr: QRCode, owner: User) -> QrOut:
    seconds = max(0, int((qr.expires_at - datetime.now(timezone.utc)).total_seconds()))
    return QrOut(payload=qr.qr_code, amount=qr.amount, expires_at=qr.expires_at, expires_in=seconds,
                 owner_name=owner.full_name, is_merchant=owner.is_merchant)


@router.post("/my", response_model=QrOut, summary="My QR (static), or a one-time QR with an amount")
def my_qr(data: MyQrIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Without amount: always the same code. With amount: one payment, valid 15 minutes."""
    return _out(qr_service.create_personal_qr(db, user, data.amount), user)


@router.get("/merchant", response_model=QrOut, summary="My shop QR (merchants only)")
def merchant_qr(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """A long-lived QR to print and put at the counter."""
    return _out(qr_service.get_or_create_merchant_qr(db, user), user)


@router.post("/resolve", response_model=QrResolveOut, summary="Check a scanned QR")
def resolve(data: QrResolveIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Shows who will be paid (and the fixed amount) before the PIN."""
    qr, owner = qr_service.resolve(db, user, data.payload)
    return QrResolveOut(name=owner.full_name, is_merchant=owner.is_merchant, amount=qr.amount,
                        expires_at=qr.expires_at)


@router.post("/pay", response_model=TransactionDetail, status_code=status.HTTP_201_CREATED,
             summary="Pay a scanned QR")
def pay(data: QrPayIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    tx = qr_service.pay(db, user, payload=data.payload, amount=data.amount, pin=data.pin,
                        note=data.note, client_ref=data.client_ref)
    return transaction_service.detail_for_wallet(db, user.wallet.wallet_id, tx.transaction_id)


# ---------- Pay at shop ----------
@router.post("/paycode", response_model=PayCodeOut, summary="Pay at shop: my one-time payment code")
def pay_code(data: PayCodeIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """The customer enters the PIN, then shows this code. The shop scans it. Valid 2 minutes, one payment."""
    qr = qr_service.create_pay_code(db, user, data.pin)
    return PayCodeOut(payload=qr.qr_code, expires_in=settings.PAY_CODE_SECONDS)


@router.post("/collect", response_model=TransactionDetail, status_code=status.HTTP_201_CREATED,
             summary="Shop: scan the customer's payment code and take the amount")
def collect(data: CollectIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    tx = qr_service.collect(db, user, payload=data.payload, amount=data.amount, note=data.note,
                            client_ref=data.client_ref)
    return transaction_service.detail_for_wallet(db, user.wallet.wallet_id, tx.transaction_id)
