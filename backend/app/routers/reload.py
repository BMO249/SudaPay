from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user, require_role
from app.errors import AppError
from app.models import User
from app.rate_limit import VOUCHER_WRONG
from app.schemas.features import AgentSummaryOut, RedeemIn, VoucherIssueIn, VoucherOut
from app.schemas.money import TransactionDetail
from app.services import reload_service, transaction_service

router = APIRouter(tags=["cash reload"])


@router.post("/reload/redeem", response_model=TransactionDetail, status_code=status.HTTP_201_CREATED,
             summary="Add money with a Cash Reload voucher")
def redeem(data: RedeemIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Type the 16-digit serial from the agent's receipt. Each voucher works once."""
    key = f"user:{user.user_id}"
    VOUCHER_WRONG.check(key)  # many wrong codes = someone is guessing
    try:
        tx = reload_service.redeem(db, user, data.serial)
    except AppError as e:
        if e.code == "VOUCHER_INVALID":
            VOUCHER_WRONG.hit(key)
        raise
    return transaction_service.detail_for_wallet(db, user.wallet.wallet_id, tx.transaction_id)


@router.post("/agent/vouchers", response_model=VoucherOut, status_code=status.HTTP_201_CREATED,
             summary="Agent: issue a voucher after taking cash")
def issue(data: VoucherIssueIn, agent: User = Depends(require_role("agent")), db: Session = Depends(get_db)):
    return reload_service.issue_voucher(db, agent, data.amount, data.pin)


@router.get("/agent/summary", response_model=AgentSummaryOut, summary="Agent: float and vouchers")
def summary(agent: User = Depends(require_role("agent")), db: Session = Depends(get_db)):
    outstanding = reload_service.outstanding(db, agent.wallet.wallet_id)
    return AgentSummaryOut(
        float_balance=agent.wallet.balance,
        outstanding=outstanding,
        available=agent.wallet.balance - outstanding,
        vouchers=reload_service.list_vouchers(db, agent),
    )
