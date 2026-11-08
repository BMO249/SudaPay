"""FastAPI dependencies shared by the routers."""
import uuid

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.errors import AppError
from app.models import User
from app.security import decode_token

# auto_error=False so we can return our own error format
bearer = HTTPBearer(auto_error=False, description="JWT from POST /auth/login")


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    """Read 'Authorization: Bearer <token>' and return the logged-in user."""
    if creds is None:
        raise AppError("UNAUTHORIZED", "Please log in.", 401)

    subject = decode_token(creds.credentials, "access")
    if subject is None:
        raise AppError("SESSION_EXPIRED", "Your session has ended. Please log in again.", 401)

    try:
        user_id = uuid.UUID(subject)
    except ValueError:
        raise AppError("SESSION_EXPIRED", "Your session has ended. Please log in again.", 401)

    user = db.get(User, user_id)
    if user is None or user.role in ("system", "biller"):  # these accounts never log in
        raise AppError("SESSION_EXPIRED", "Your session has ended. Please log in again.", 401)
    return user


def require_role(*roles: str):
    """Dependency: only users with one of these roles may call the endpoint."""

    def checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise AppError("FORBIDDEN", "You do not have access to this page.", 403)
        return user

    return checker
