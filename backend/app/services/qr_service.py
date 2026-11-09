"""QR codes: receive money (My QR) and pay merchants (Scan).

What is inside a QR image?  Only a random code, for example:
    SUDAPAY:1:Xk3...random...
It contains no name, no phone and no amount. The server looks the code up
in qr_codes, so a QR cannot be changed or faked by editing the image.

Two kinds:
- Static QR (My QR and the shop QR): the same code every time, valid for years,
  can be paid many times. The payer types the amount. It can be printed or shared.
- QR with a fixed amount: works for ONE payment and only for 15 minutes,
  so the same amount cannot be taken twice.
"""
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.errors import AppError
from app.models import QRCode, Transaction, User, Wallet
from app.security import random_token
from app.services import auth_service, transfer_service

PREFIX = "SUDAPAY:1:"


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _new_payload() -> str:
    return PREFIX + random_token(24)


def create_personal_qr(db: Session, user: User, amount: Decimal | None) -> QRCode:
    """No amount: the user's static QR (always the same). With amount: a new one-time QR."""
    if amount is None:
        return get_or_create_static_qr(db, user)
    transfer_service.check_amount(amount)
    qr = QRCode(
        wallet_id=user.wallet.wallet_id,
        qr_code=_new_payload(),
        amount=amount,
        expires_at=_now() + timedelta(minutes=settings.QR_AMOUNT_MINUTES),
    )
    db.add(qr)
    db.commit()
    db.refresh(qr)
    return qr


def get_or_create_static_qr(db: Session, user: User) -> QRCode:
    """The user's static QR. Same code every time; a new one is made only near the end."""
    qr = db.scalar(
        select(QRCode)
        .where(QRCode.wallet_id == user.wallet.wallet_id,
               QRCode.amount.is_(None),
               QRCode.expires_at > _now() + timedelta(days=30))
        .order_by(QRCode.expires_at.desc())
        .limit(1)
    )
    if qr is None:
        qr = QRCode(
            wallet_id=user.wallet.wallet_id,
            qr_code=_new_payload(),
            amount=None,
            expires_at=_now() + timedelta(days=settings.STATIC_QR_DAYS),
        )
        db.add(qr)
        db.commit()
        db.refresh(qr)
    return qr


def get_or_create_merchant_qr(db: Session, merchant: User) -> QRCode:
    """The shop QR to print. Merchants only. It is the same code as their static QR."""
    if not merchant.is_merchant:
        raise AppError("NOT_A_MERCHANT", "Only merchant accounts have a shop QR.", 403)
    return get_or_create_static_qr(db, merchant)


def resolve(db: Session, payer: User, payload: str, lock: bool = False) -> tuple[QRCode, User]:
    """Check a scanned QR. Returns (qr row, owner). Errors if fake, expired or my own."""
    payload = (payload or "").strip()
    if not payload.startswith(PREFIX):
        raise AppError("QR_INVALID", "This is not a SudaPay QR code.")

    q = select(QRCode).where(QRCode.qr_code == payload)
    if lock:
        q = q.with_for_update()
    qr = db.scalar(q)
    if qr is None:
        raise AppError("QR_INVALID", "This QR code is not valid.", 404)
    if qr.expires_at <= _now():
        raise AppError("QR_EXPIRED", "This QR code has expired. Ask for a new one.")

    owner = db.scalar(select(User).join(Wallet).where(Wallet.wallet_id == qr.wallet_id))
    if owner.user_id == payer.user_id:
        raise AppError("CANNOT_SEND_TO_SELF", "You cannot pay your own QR code.")
    return qr, owner


def pay(
    db: Session, payer: User, *, payload: str, amount: Decimal | None, pin: str,
    note: str | None = None, client_ref: str | None = None,
) -> Transaction:
    existing = transfer_service.find_by_client_ref(db, payer.wallet.wallet_id, client_ref)
    if existing is not None:
        return existing

    # 1. check the QR and the amount (no lock yet)
    qr, owner = resolve(db, payer, payload)
    if qr.amount is not None:
        if amount is not None and amount != qr.amount:
            raise AppError("QR_AMOUNT_MISMATCH", "The amount must match the QR code.")
        amount = qr.amount
    elif amount is None:
        raise AppError("AMOUNT_REQUIRED", "Enter the amount to pay.")
    transfer_service.check_amount(amount)

    # 2. PIN (this commits its own counter, so it must happen before we lock anything)
    auth_service.check_pin(db, payer, pin)

    # 3. lock the QR row and check again: a one-time QR cannot be paid twice
    qr, owner = resolve(db, payer, payload, lock=True)
    tx = transfer_service.transfer(
        db, sender_wallet_id=payer.wallet.wallet_id, receiver_wallet_id=qr.wallet_id,
        amount=amount, tx_type="qr_payment", note=note, client_ref=client_ref, commit=False,
    )
    # 4. a QR with an amount is single use: expire it in the same transaction
    if qr.amount is not None:
        qr.expires_at = _now()
    db.commit()
    return tx
