"""Create in-app notifications. The caller commits."""
import uuid

from sqlalchemy.orm import Session

from app.messages import t
from app.models import Notification, User


def notify(db: Session, user: User, key: str, transaction_id: uuid.UUID | None = None, **values) -> None:
    """Add a notification written in the user's own language."""
    db.add(Notification(
        user_id=user.user_id,
        transaction_id=transaction_id,
        message=t(key, user.language, **values),
    ))
