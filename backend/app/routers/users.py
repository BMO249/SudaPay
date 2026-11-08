from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import User
from app.rate_limit import lookup_limit
from app.schemas.money import RecipientOut
from app.schemas.user import LanguageIn, UserOut
from app.services import transfer_service
from app.utils.phone import local_format

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me", response_model=UserOut, summary="My profile")
def me(user: User = Depends(get_current_user)):
    return user


@router.patch("/me/language", response_model=UserOut, summary="Change my language")
def set_language(data: LanguageIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """New notifications and SMS replies will use this language."""
    user.language = data.language
    db.commit()
    return user


@router.get("/lookup", response_model=RecipientOut, summary="Find who owns a phone number",
            dependencies=[Depends(lookup_limit)])
def lookup(
    phone: str = Query(..., description="e.g. 0912345678"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Shows the recipient name before sending, so the user can check it."""
    r = transfer_service.find_recipient(db, user, phone)
    return RecipientOut(full_name=r.full_name, phone_local=local_format(r.phone_number), is_merchant=r.is_merchant)
