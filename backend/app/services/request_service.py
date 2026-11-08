"""Request money and split bill.

A request is only a message: "please pay me X". No money moves until the
payer accepts and enters the PIN. Then the request is paid with transfer()
and marked 'paid' in the same database transaction.

Split bill: the total is divided equally between the people (and me, if
I was part of it). Each person gets their own request with the same group_id.
"""
import uuid
from datetime import datetime, timedelta, timezone
from decimal import ROUND_DOWN, Decimal

from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session

from app.config import settings
from app.errors import AppError
from app.messages import money
from app.models import MoneyRequest, Transaction, User
from app.services import auth_service, transfer_service
from app.services.notification_service import notify

CENT = Decimal("0.01")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def expire_old(db: Session) -> None:
    """Pending requests older than their expiry become 'expired'."""
    db.execute(
        update(MoneyRequest)
        .where(MoneyRequest.status == "pending", MoneyRequest.expires_at <= _now())
        .values(status="expired")
    )
    db.commit()


def _check_pending_limit(db: Session, requester: User, adding: int) -> None:
    pending = db.scalar(
        select(func.count()).select_from(MoneyRequest)
        .where(MoneyRequest.requester_id == requester.user_id, MoneyRequest.status == "pending",
               MoneyRequest.expires_at > _now())
    )
    if pending + adding > settings.MAX_PENDING_REQUESTS:
        raise AppError("TOO_MANY_REQUESTS", "You have too many open requests. Wait for some to be answered.")


def _new_request(db: Session, requester: User, payer: User, amount: Decimal, note: str | None,
                 group_id: uuid.UUID | None) -> MoneyRequest:
    req = MoneyRequest(
        requester_id=requester.user_id, payer_id=payer.user_id, amount=amount, note=note,
        group_id=group_id, expires_at=_now() + timedelta(days=settings.REQUEST_VALID_DAYS),
    )
    db.add(req)
    note_text = f' "{note}"' if note else ""
    notify(db, payer, "request_new", name=requester.full_name, amount=money(amount), note=note_text)
    return req


def create(db: Session, requester: User, *, phone: str, amount: Decimal, note: str | None) -> MoneyRequest:
    transfer_service.check_amount(amount)
    payer = transfer_service.find_recipient(db, requester, phone)
    _check_pending_limit(db, requester, 1)
    req = _new_request(db, requester, payer, amount, note, None)
    db.commit()
    db.refresh(req)
    return req


def split(db: Session, requester: User, *, phones: list[str], total: Decimal, note: str | None,
          include_me: bool) -> list[MoneyRequest]:
    payers: dict[uuid.UUID, User] = {}
    for p in phones:
        u = transfer_service.find_recipient(db, requester, p)
        payers[u.user_id] = u  # the same person twice counts once
    if not payers:
        raise AppError("SPLIT_EMPTY", "Add at least one person.")
    if len(payers) > settings.MAX_SPLIT_PEOPLE:
        raise AppError("SPLIT_TOO_MANY", f"You can split with at most {settings.MAX_SPLIT_PEOPLE} people.")

    people = len(payers) + (1 if include_me else 0)
    share = (total / people).quantize(CENT, ROUND_DOWN)
    transfer_service.check_amount(share)
    # Cents that do not divide equally: added to the first person if I am not part of it.
    remainder = total - share * people

    _check_pending_limit(db, requester, len(payers))
    group_id = uuid.uuid4()
    requests = []
    for i, payer in enumerate(payers.values()):
        amount = share + (remainder if (i == 0 and not include_me) else Decimal("0"))
        requests.append(_new_request(db, requester, payer, amount, note, group_id))
    db.commit()
    for r in requests:
        db.refresh(r)
    return requests


def list_for(db: Session, user: User, box: str, status: str | None, limit: int = 50) -> list[MoneyRequest]:
    expire_old(db)
    col = MoneyRequest.payer_id if box == "incoming" else MoneyRequest.requester_id
    q = select(MoneyRequest).where(col == user.user_id)
    if status:
        q = q.where(MoneyRequest.status == status)
    return list(db.scalars(q.order_by(MoneyRequest.created_at.desc()).limit(limit)))


def get_for(db: Session, user: User, request_id: uuid.UUID, lock: bool = False) -> MoneyRequest:
    q = select(MoneyRequest).where(
        MoneyRequest.request_id == request_id,
        or_(MoneyRequest.payer_id == user.user_id, MoneyRequest.requester_id == user.user_id),
    )
    if lock:
        q = q.with_for_update()
    req = db.scalar(q)
    if req is None:
        raise AppError("REQUEST_NOT_FOUND", "Request not found.", 404)
    return req


def _ensure_pending(req: MoneyRequest) -> None:
    if req.status == "pending" and req.expires_at <= _now():
        raise AppError("REQUEST_EXPIRED", "This request has expired.")
    if req.status != "pending":
        raise AppError("REQUEST_CLOSED", f"This request is already {req.status}.", extra={"status": req.status})


def pay(db: Session, payer: User, request_id: uuid.UUID, pin: str, client_ref: str | None) -> Transaction:
    req = get_for(db, payer, request_id)
    if req.payer_id != payer.user_id:
        raise AppError("FORBIDDEN", "Only the person asked to pay can pay this request.", 403)
    if req.status == "paid" and req.transaction_id:
        return db.get(Transaction, req.transaction_id)  # already paid (retry)
    _ensure_pending(req)

    auth_service.check_pin(db, payer, pin)  # commits its counter, so before any lock

    req = get_for(db, payer, request_id, lock=True)
    _ensure_pending(req)
    tx = transfer_service.transfer(
        db, sender_wallet_id=payer.wallet.wallet_id, receiver_wallet_id=req.requester.wallet.wallet_id,
        amount=req.amount, tx_type="request_payment", note=req.note, client_ref=client_ref, commit=False,
    )
    req.status = "paid"
    req.transaction_id = tx.transaction_id
    req.responded_at = _now()
    db.commit()
    return tx


def decline(db: Session, payer: User, request_id: uuid.UUID) -> MoneyRequest:
    req = get_for(db, payer, request_id, lock=True)
    if req.payer_id != payer.user_id:
        raise AppError("FORBIDDEN", "Only the person asked to pay can decline.", 403)
    _ensure_pending(req)
    req.status, req.responded_at = "declined", _now()
    notify(db, req.requester, "request_declined", name=payer.full_name, amount=money(req.amount))
    db.commit()
    return req


def cancel(db: Session, requester: User, request_id: uuid.UUID) -> MoneyRequest:
    req = get_for(db, requester, request_id, lock=True)
    if req.requester_id != requester.user_id:
        raise AppError("FORBIDDEN", "Only the person who asked can cancel.", 403)
    _ensure_pending(req)
    req.status, req.responded_at = "cancelled", _now()
    notify(db, req.payer, "request_cancelled", name=requester.full_name, amount=money(req.amount))
    db.commit()
    return req
