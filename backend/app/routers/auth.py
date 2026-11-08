from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import User
from app.rate_limit import LOGIN, REGISTER, per_ip
from app.schemas.auth import LoginIn, PinIn, PinOkOut, RegisterIn, TokenOut
from app.schemas.user import UserOut
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["auth"])


def _token_out(user: User) -> TokenOut:
    token, expires_in = auth_service.issue_access_token(user)
    return TokenOut(access_token=token, expires_in=expires_in, user=UserOut.model_validate(user))


@router.post(
    "/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED,
    summary="Create the account and wallet (after OTP)", dependencies=[Depends(per_ip(REGISTER))],
)
def register(data: RegisterIn, db: Session = Depends(get_db)):
    """Creates the user and the wallet with the welcome balance, then logs the user in."""
    user = auth_service.register_user(db, data)
    return _token_out(user)


@router.post("/login", response_model=TokenOut, summary="Log in with phone and password",
             dependencies=[Depends(per_ip(LOGIN))])
def login(data: LoginIn, db: Session = Depends(get_db)):
    user = auth_service.login(db, data.phone, data.password)
    return _token_out(user)


@router.post("/refresh", response_model=TokenOut, summary="Get a new token while active")
def refresh(user: User = Depends(get_current_user)):
    """The app calls this while the user is active, so active users stay logged in.
    After 10 minutes without activity the app logs out and stops refreshing."""
    return _token_out(user)


@router.post("/pin/verify", response_model=PinOkOut, summary="Check the 6-digit PIN")
def pin_verify(data: PinIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Locks the PIN for 15 minutes after 5 wrong tries."""
    auth_service.check_pin(db, user, data.pin)
    return PinOkOut()
