from typing import Literal

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import User
from app.schemas.features import AirtimeIn, BillerOut, BillPayIn
from app.schemas.money import TransactionDetail
from app.services import bill_service, transaction_service

router = APIRouter(prefix="/bills", tags=["bills"])

Category = Literal["electricity", "water", "telecom", "internet", "tv", "education", "government"]


@router.get("/billers", response_model=list[BillerOut], summary="Billers and mobile operators")
def billers(category: Category | None = Query(None), db: Session = Depends(get_db),
            _: User = Depends(get_current_user)):
    return bill_service.list_billers(db, category)


@router.post("/pay", response_model=TransactionDetail, status_code=status.HTTP_201_CREATED,
             summary="Pay a bill (electricity, water, internet ...)")
def pay(data: BillPayIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """For prepaid electricity the receipt note contains the 20-digit meter token."""
    tx = bill_service.pay_bill(db, user, biller_code=data.biller_code, reference=data.reference,
                               amount=data.amount, pin=data.pin, client_ref=data.client_ref)
    return transaction_service.detail_for_wallet(db, user.wallet.wallet_id, tx.transaction_id)


@router.post("/airtime", response_model=TransactionDetail, status_code=status.HTTP_201_CREATED,
             summary="Buy airtime for any Sudan number")
def airtime(data: AirtimeIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    tx = bill_service.topup_airtime(db, user, operator_code=data.operator_code, phone=data.phone,
                                    amount=data.amount, pin=data.pin, client_ref=data.client_ref)
    return transaction_service.detail_for_wallet(db, user.wallet.wallet_id, tx.transaction_id)
