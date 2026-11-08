from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import Notification, User
from app.schemas.money import OverviewOut, WalletOut
from app.services import transaction_service

router = APIRouter(prefix="/wallet", tags=["wallet"])


@router.get("", response_model=WalletOut, summary="My wallet and balance")
def my_wallet(user: User = Depends(get_current_user)):
    return user.wallet


@router.get("/overview", response_model=OverviewOut, summary="Dashboard data in one call")
def overview(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Balance, the 5 newest transactions and the unread notification count."""
    items, _ = transaction_service.list_for_wallet(db, user.wallet.wallet_id, limit=5)
    unread = db.scalar(
        select(func.count()).select_from(Notification)
        .where(Notification.user_id == user.user_id, Notification.is_read.is_(False))
    )
    return OverviewOut(
        wallet=WalletOut.model_validate(user.wallet),
        recent_transactions=items,
        unread_notifications=unread,
    )
