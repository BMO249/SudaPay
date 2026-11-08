"""Lock a user after 5 wrong tries (PIN or password).

The counters live in the users table, so they survive a server restart.
After the 5th wrong try the account part (PIN or login) is locked for
LOCK_MINUTES and the counter goes back to 0.
"""
from datetime import datetime, timedelta, timezone

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.config import settings
from app.errors import AppError
from app.models import User

# kind -> (counter column, locked-until column, error code when locked)
KINDS = {
    "pin": ("failed_pin_attempts", "pin_locked_until", "PIN_LOCKED"),
    "login": ("failed_login_attempts", "login_locked_until", "ACCOUNT_LOCKED"),
}

LOCK_MESSAGES = {
    "pin": "Too many wrong PIN tries. Try again later.",
    "login": "Too many wrong password tries. Try again later.",
}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _locked_error(kind: str, until: datetime) -> AppError:
    seconds = max(1, int((until - _now()).total_seconds()))
    return AppError(KINDS[kind][2], LOCK_MESSAGES[kind], 429, {"retry_after": seconds})


def ensure_not_locked(user: User, kind: str) -> None:
    until = getattr(user, KINDS[kind][1])
    if until is not None and until > _now():
        raise _locked_error(kind, until)


def record_failure(db: Session, user: User, kind: str) -> int:
    """Add one wrong try and commit. Returns how many tries are left (0 = now locked)."""
    count_col, until_col, _ = KINDS[kind]

    # Increase the counter inside the database (safe if two requests come at once)
    new_count = db.execute(
        update(User)
        .where(User.user_id == user.user_id)
        .values({count_col: getattr(User, count_col) + 1})
        .returning(getattr(User, count_col))
    ).scalar_one()

    if new_count >= settings.MAX_WRONG_ATTEMPTS:
        until = _now() + timedelta(minutes=settings.LOCK_MINUTES)
        db.execute(
            update(User)
            .where(User.user_id == user.user_id)
            .values({count_col: 0, until_col: until})
        )
        db.commit()
        return 0

    db.commit()
    return settings.MAX_WRONG_ATTEMPTS - new_count


def record_success(db: Session, user: User, kind: str) -> None:
    """Reset the counter after a correct try (the caller commits)."""
    count_col, until_col, _ = KINDS[kind]
    if getattr(user, count_col) or getattr(user, until_col):
        setattr(user, count_col, 0)
        setattr(user, until_col, None)


def fail(db: Session, user: User, kind: str, code: str, message: str) -> None:
    """Record a wrong try, then raise the right error (wrong value or now locked)."""
    left = record_failure(db, user, kind)
    db.refresh(user)
    if left == 0:
        raise _locked_error(kind, getattr(user, KINDS[kind][1]))
    raise AppError(code, message, 400 if kind == "pin" else 401, {"attempts_left": left})
