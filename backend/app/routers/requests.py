import uuid
from typing import Literal

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import MoneyRequest, User
from app.schemas.features import RequestIn, RequestOut, RequestPayIn, SplitIn
from app.schemas.money import TransactionDetail
from app.services import request_service, transaction_service
from app.utils.phone import local_format

router = APIRouter(prefix="/requests", tags=["requests"])


def _out(req: MoneyRequest, me: User) -> RequestOut:
    incoming = req.payer_id == me.user_id
    other = req.requester if incoming else req.payer
    return RequestOut(
        request_id=req.request_id, direction="incoming" if incoming else "outgoing",
        counterpart_name=other.full_name, counterpart_phone=local_format(other.phone_number),
        amount=req.amount, note=req.note, status=req.status, group_id=req.group_id,
        transaction_id=req.transaction_id, expires_at=req.expires_at, created_at=req.created_at,
    )


@router.post("", response_model=RequestOut, status_code=status.HTTP_201_CREATED, summary="Request money")
def create(data: RequestIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    req = request_service.create(db, user, phone=data.phone, amount=data.amount, note=data.note)
    return _out(req, user)


@router.post("/split", response_model=list[RequestOut], status_code=status.HTTP_201_CREATED,
             summary="Split a bill between people")
def split(data: SplitIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    reqs = request_service.split(db, user, phones=data.phones, total=data.total_amount,
                                 note=data.note, include_me=data.include_me)
    return [_out(r, user) for r in reqs]


@router.get("", response_model=list[RequestOut], summary="My requests")
def list_requests(
    box: Literal["incoming", "outgoing"] = Query("incoming"),
    status_filter: Literal["pending", "paid", "declined", "cancelled", "expired"] | None = Query(None, alias="status"),
    user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    return [_out(r, user) for r in request_service.list_for(db, user, box, status_filter)]


@router.post("/{request_id}/pay", response_model=TransactionDetail, summary="Pay a request")
def pay(request_id: uuid.UUID, data: RequestPayIn, user: User = Depends(get_current_user),
        db: Session = Depends(get_db)):
    tx = request_service.pay(db, user, request_id, data.pin, data.client_ref)
    return transaction_service.detail_for_wallet(db, user.wallet.wallet_id, tx.transaction_id)


@router.post("/{request_id}/decline", response_model=RequestOut, summary="Decline a request")
def decline(request_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _out(request_service.decline(db, user, request_id), user)


@router.post("/{request_id}/cancel", response_model=RequestOut, summary="Cancel my request")
def cancel(request_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _out(request_service.cancel(db, user, request_id), user)
