"""Read transactions: history list, details (receipt), recent recipients.

A transaction row has a sender and a receiver. The same row looks different
for each side: 'out' for the sender, 'in' for the receiver.
"""
import uuid
from datetime import datetime

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.errors import AppError
from app.models import Transaction, User, Wallet
from app.schemas.money import RecentRecipient, TransactionDetail, TransactionItem
from app.utils.phone import local_format


def reference(tx_id: uuid.UUID) -> str:
    """Short id people can read on a receipt, e.g. SP-9F2A71C4."""
    return "SP-" + tx_id.hex[:8].upper()


def _owners(db: Session, wallet_ids: set[uuid.UUID]) -> dict[uuid.UUID, User]:
    """wallet_id -> owner, in one query."""
    if not wallet_ids:
        return {}
    rows = db.execute(
        select(Wallet.wallet_id, User).join(User, User.user_id == Wallet.user_id)
        .where(Wallet.wallet_id.in_(wallet_ids))
    ).all()
    return {wid: user for wid, user in rows}


def _item(tx: Transaction, my_wallet_id: uuid.UUID, owners: dict) -> TransactionItem:
    outgoing = tx.sender_wallet_id == my_wallet_id
    other = owners[tx.receiver_wallet_id if outgoing else tx.sender_wallet_id]
    return TransactionItem(
        transaction_id=tx.transaction_id,
        reference=reference(tx.transaction_id),
        type=tx.type,
        status=tx.status,
        direction="out" if outgoing else "in",
        amount=tx.amount,
        fee=tx.fee,
        counterpart_name=other.full_name,
        counterpart_phone=local_format(other.phone_number),
        counterpart_is_merchant=other.is_merchant,
        note=tx.note,
        created_at=tx.created_at,
    )


def list_for_wallet(
    db: Session, wallet_id: uuid.UUID, *, limit: int = 20, before: datetime | None = None,
    tx_type: str | None = None, direction: str | None = None,
) -> tuple[list[TransactionItem], datetime | None]:
    q = select(Transaction)
    if direction == "out":
        q = q.where(Transaction.sender_wallet_id == wallet_id)
    elif direction == "in":
        q = q.where(Transaction.receiver_wallet_id == wallet_id)
    else:
        q = q.where(or_(Transaction.sender_wallet_id == wallet_id,
                        Transaction.receiver_wallet_id == wallet_id))
    if tx_type:
        q = q.where(Transaction.type == tx_type)
    if before:
        q = q.where(Transaction.created_at < before)

    rows = db.scalars(q.order_by(Transaction.created_at.desc()).limit(limit + 1)).all()
    has_more = len(rows) > limit
    rows = rows[:limit]

    owners = _owners(db, {w for tx in rows for w in (tx.sender_wallet_id, tx.receiver_wallet_id)})
    items = [_item(tx, wallet_id, owners) for tx in rows]
    next_before = rows[-1].created_at if has_more else None
    return items, next_before


def detail_for_wallet(db: Session, wallet_id: uuid.UUID, tx_id: uuid.UUID) -> TransactionDetail:
    tx = db.get(Transaction, tx_id)
    # Only the sender or the receiver may see it. Others get "not found".
    if tx is None or wallet_id not in (tx.sender_wallet_id, tx.receiver_wallet_id):
        raise AppError("TRANSACTION_NOT_FOUND", "Transaction not found.", 404)

    owners = _owners(db, {tx.sender_wallet_id, tx.receiver_wallet_id})
    item = _item(tx, wallet_id, owners)
    sender, receiver = owners[tx.sender_wallet_id], owners[tx.receiver_wallet_id]
    outgoing = item.direction == "out"
    return TransactionDetail(
        **item.model_dump(),
        sender_name=sender.full_name,
        sender_phone=local_format(sender.phone_number),
        receiver_name=receiver.full_name,
        receiver_phone=local_format(receiver.phone_number),
        net_amount=tx.amount - tx.fee,
        balance_after=tx.sender_balance_after if outgoing else tx.receiver_balance_after,
    )


def recent_recipients(db: Session, wallet_id: uuid.UUID, limit: int = 5) -> list[RecentRecipient]:
    """People I sent money to by phone, newest first (for quick send)."""
    last = (
        select(Transaction.receiver_wallet_id, func.max(Transaction.created_at).label("last_at"))
        .where(Transaction.sender_wallet_id == wallet_id,
               Transaction.type.in_(("phone_transfer", "sms_transfer")))
        .group_by(Transaction.receiver_wallet_id)
        .subquery()
    )
    rows = db.execute(
        select(User.full_name, User.phone_number, last.c.last_at)
        .join(Wallet, Wallet.user_id == User.user_id)
        .join(last, last.c.receiver_wallet_id == Wallet.wallet_id)
        .order_by(last.c.last_at.desc())
        .limit(limit)
    ).all()
    return [RecentRecipient(full_name=n, phone_local=local_format(p), last_sent_at=at) for n, p, at in rows]
