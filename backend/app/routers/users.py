from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import User
from app.schemas.user import LanguageIn, UserOut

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
