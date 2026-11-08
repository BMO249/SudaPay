"""Cash Reload: add money to a wallet with cash, through an agent.

1. The customer gives cash to an agent (a shop or kiosk).
2. The agent issues a voucher in the app. The voucher has a 16-digit serial code.
   The agent's wallet must hold enough float for all its active vouchers.
3. The customer types the serial code in the app (Reload).
4. transfer() moves the amount from the agent wallet to the customer wallet,
   and the voucher becomes 'redeemed' in the same database transaction.

The serial code works once only. The voucher row is locked (FOR UPDATE)
so two people cannot redeem the same code at the same moment.
"""
import re
import secrets
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.errors import AppError
from app.models import ReloadVoucher, Transaction, User
from app.services import auth_service, transfer_service


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _new_serial() -> str:
    # 16 random digits, first digit not 0 so it never looks shorter
    return str(secrets.randbelow(9) + 1) + "".join(str(secrets.randbelow(10)) for _ in range(15))


def format_serial(serial: str) -> str:
    """4821773019562048 -> 4821-7730-1956-2048"""
    return "-".join(serial[i:i + 4] for i in range(0, 16, 4))


def clean_serial(raw: str) -> str:
    """Accept spaces or dashes: '4821 7730-1956 2048' -> '4821773019562048'."""
    digits = re.sub(r"[\s\-]", "", raw or "")
    if not re.fullmatch(r"\d{16}", digits):
        raise AppError("VOUCHER_FORMAT", "The voucher code must have 16 digits.")
    return digits


def outstanding(db: Session, agent_wallet_id) -> Decimal:
    """Total of this agent's vouchers that can still be redeemed."""
    return db.scalar(
        select(func.coalesce(func.sum(ReloadVoucher.amount), 0)).where(
            ReloadVoucher.agent_wallet_id == agent_wallet_id,
            ReloadVoucher.status == "active",
            ReloadVoucher.expires_at > _now(),
        )
    )


def issue_voucher(db: Session, agent: User, amount: Decimal, pin: str) -> ReloadVoucher:
    if amount < settings.VOUCHER_MIN or amount > settings.VOUCHER_MAX:
        raise AppError("VOUCHER_AMOUNT", "Voucher amount is outside the allowed range.",
                       extra={"min": str(settings.VOUCHER_MIN), "max": str(settings.VOUCHER_MAX)})
    auth_service.check_pin(db, agent, pin)

    # Lock the agent wallet so two vouchers issued together cannot pass the float check.
    wallet = transfer_service._lock_wallet(db, agent.wallet.wallet_id)
    if wallet.balance < outstanding(db, wallet.wallet_id) + amount:
        db.rollback()
        raise AppError("AGENT_FLOAT_LOW", "Agent balance is not enough to cover this voucher.")

    voucher = None
    for _ in range(5):  # a repeated serial is almost impossible, but we retry to be sure
        serial = _new_serial()
        if db.scalar(select(ReloadVoucher.voucher_id).where(ReloadVoucher.serial_code == serial)) is None:
            voucher = ReloadVoucher(
                serial_code=serial, amount=amount, agent_wallet_id=wallet.wallet_id,
                expires_at=_now() + timedelta(days=settings.VOUCHER_VALID_DAYS),
            )
            break
    db.add(voucher)
    db.commit()
    db.refresh(voucher)
    return voucher


def list_vouchers(db: Session, agent: User, limit: int = 50) -> list[ReloadVoucher]:
    return list(db.scalars(
        select(ReloadVoucher).where(ReloadVoucher.agent_wallet_id == agent.wallet.wallet_id)
        .order_by(ReloadVoucher.created_at.desc()).limit(limit)
    ))


def redeem(db: Session, user: User, raw_serial: str) -> Transaction:
    serial = clean_serial(raw_serial)

    voucher = db.scalar(
        select(ReloadVoucher).where(ReloadVoucher.serial_code == serial).with_for_update()
    )
    if voucher is None:
        db.rollback()
        raise AppError("VOUCHER_INVALID", "This voucher code is not valid. Check the number on your receipt.", 404)
    if voucher.status == "redeemed":
        db.rollback()
        raise AppError("VOUCHER_USED", "This voucher has already been used.")
    if voucher.status == "expired" or voucher.expires_at <= _now():
        voucher.status = "expired"
        db.commit()
        raise AppError("VOUCHER_EXPIRED", "This voucher has expired. Please contact the agent.")
    if voucher.agent_wallet_id == user.wallet.wallet_id:
        db.rollback()
        raise AppError("CANNOT_SEND_TO_SELF", "Agents cannot redeem their own vouchers.")

    tx = transfer_service.transfer(
        db, sender_wallet_id=voucher.agent_wallet_id, receiver_wallet_id=user.wallet.wallet_id,
        amount=voucher.amount, tx_type="cash_reload",
        bill_reference=f"****{serial[-4:]}", commit=False,  # last 4 digits on the receipt
    )
    voucher.status = "redeemed"
    voucher.redeemed_at = _now()
    voucher.transaction_id = tx.transaction_id
    db.commit()
    return tx
