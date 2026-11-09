"""Owner dashboard. Only users with role 'admin'."""
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.deps import require_role
from app.errors import AppError
from app.models import Transaction, User, Wallet
from app.schemas.features import AdminRoleIn, AdminStatsOut, AdminUserOut
from app.schemas.money import TransactionItem
from app.services import transaction_service
from app.utils.phone import local_format, normalize_phone

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_role("admin"))])


def _sum_balance(db: Session, *roles: str) -> Decimal:
    return db.scalar(
        select(func.coalesce(func.sum(Wallet.balance), 0)).join(User).where(User.role.in_(roles))
    )


@router.get("/stats", response_model=AdminStatsOut, summary="Business numbers")
def stats(db: Session = Depends(get_db)):
    sudan = timezone(timedelta(hours=settings.TIMEZONE_HOURS))
    today = datetime.now(sudan).replace(hour=0, minute=0, second=0, microsecond=0)
    count = lambda q: db.scalar(select(func.count()).select_from(q.subquery()))  # noqa: E731

    by_type = dict(db.execute(
        select(Transaction.type, func.count()).where(Transaction.created_at >= today).group_by(Transaction.type)
    ).all())
    return AdminStatsOut(
        users=count(select(User.user_id).where(User.role == "customer")),
        merchants=count(select(User.user_id).where(User.is_merchant.is_(True), User.role == "customer")),
        agents=count(select(User.user_id).where(User.role == "agent")),
        frozen_wallets=count(select(Wallet.wallet_id).where(Wallet.is_active.is_(False))),
        customer_money=_sum_balance(db, "customer"),
        agent_float=_sum_balance(db, "agent"),
        revenue_balance=_sum_balance(db, "system"),
        transactions_today=sum(by_type.values()),
        volume_today=db.scalar(
            select(func.coalesce(func.sum(Transaction.amount), 0)).where(Transaction.created_at >= today)
        ),
        fees_total=db.scalar(select(func.coalesce(func.sum(Transaction.fee), 0))),
        by_type_today=by_type,
    )


@router.get("/users", response_model=list[AdminUserOut], summary="Search users")
def users(
    search: str | None = Query(None, description="Name, phone or email"),
    limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    q = select(User, Wallet).join(Wallet, Wallet.user_id == User.user_id)
    if search:
        like = f"%{search.strip()}%"
        phone = normalize_phone(search)
        q = q.where(or_(User.full_name.ilike(like), User.email.ilike(like),
                        User.phone_number == (phone or search)))
    rows = db.execute(q.order_by(User.created_at.desc()).limit(limit).offset(offset)).all()
    return [
        AdminUserOut(
            user_id=u.user_id, full_name=u.full_name, phone_local=local_format(u.phone_number),
            email=u.email, role=u.role, is_merchant=u.is_merchant, is_verified=u.is_verified,
            wallet_active=w.is_active, balance=w.balance, created_at=u.created_at,
        )
        for u, w in rows
    ]


def _set_active(db: Session, user_id: uuid.UUID, active: bool, admin: User) -> dict:
    wallet = db.scalar(select(Wallet).where(Wallet.user_id == user_id))
    if wallet is None:
        raise AppError("USER_NOT_FOUND", "User not found.", 404)
    if wallet.user_id == admin.user_id:
        raise AppError("FORBIDDEN", "You cannot freeze your own account.", 403)
    wallet.is_active = active
    db.commit()
    return {"user_id": str(user_id), "wallet_active": active}


@router.post("/users/{user_id}/freeze", summary="Freeze a wallet (stop all payments)")
def freeze(user_id: uuid.UUID, db: Session = Depends(get_db), admin: User = Depends(require_role("admin"))):
    return _set_active(db, user_id, False, admin)


@router.post("/users/{user_id}/unfreeze", summary="Unfreeze a wallet")
def unfreeze(user_id: uuid.UUID, db: Session = Depends(get_db), admin: User = Depends(require_role("admin"))):
    return _set_active(db, user_id, True, admin)


@router.post("/users/{user_id}/role", summary="Make an account a customer, merchant or agent")
def set_role(user_id: uuid.UUID, data: AdminRoleIn, db: Session = Depends(get_db),
             admin: User = Depends(require_role("admin"))):
    """For example: an agent sells Cash Reload vouchers, a merchant gets a shop QR."""
    if user_id == admin.user_id:
        raise AppError("FORBIDDEN", "You cannot change your own account.", 403)
    user = db.get(User, user_id)
    if user is None or user.role not in ("customer", "agent"):
        raise AppError("USER_NOT_FOUND", "User not found.", 404)
    user.role = data.role
    user.is_merchant = data.is_merchant and data.role == "customer"
    db.commit()
    return {"user_id": str(user.user_id), "role": user.role, "is_merchant": user.is_merchant}


@router.get("/transactions", response_model=list[TransactionItem], summary="Latest transactions (all users)")
def transactions(limit: int = Query(50, ge=1, le=200), db: Session = Depends(get_db)):
    rows = db.scalars(select(Transaction).order_by(Transaction.created_at.desc()).limit(limit)).all()
    owners = transaction_service._owners(db, {w for t in rows for w in (t.sender_wallet_id, t.receiver_wallet_id)})
    # shown from the sender's side: counterpart = receiver
    return [transaction_service._item(t, t.sender_wallet_id, owners) for t in rows]
