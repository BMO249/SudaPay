import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.errors import AppError
from app.models import Notification, User
from app.schemas.money import NotificationOut, NotificationPage, UnreadCountOut

router = APIRouter(prefix="/notifications", tags=["notifications"])


def _unread(db: Session, user: User) -> int:
    return db.scalar(
        select(func.count()).select_from(Notification)
        .where(Notification.user_id == user.user_id, Notification.is_read.is_(False))
    )


@router.get("", response_model=NotificationPage, summary="My notifications, newest first")
def list_notifications(
    limit: int = Query(30, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.scalars(
        select(Notification).where(Notification.user_id == user.user_id)
        .order_by(Notification.created_at.desc()).limit(limit).offset(offset)
    ).all()
    return NotificationPage(items=items, unread_count=_unread(db, user))


@router.get("/unread-count", response_model=UnreadCountOut, summary="Number for the bell badge")
def unread_count(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return UnreadCountOut(unread_count=_unread(db, user))


@router.post("/{notification_id}/read", response_model=NotificationOut, summary="Mark one as read")
def mark_read(notification_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    n = db.get(Notification, notification_id)
    if n is None or n.user_id != user.user_id:
        raise AppError("NOTIFICATION_NOT_FOUND", "Notification not found.", 404)
    n.is_read = True
    db.commit()
    return n


@router.post("/read-all", response_model=UnreadCountOut, summary="Mark all as read")
def mark_all_read(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.execute(
        update(Notification)
        .where(Notification.user_id == user.user_id, Notification.is_read.is_(False))
        .values(is_read=True)
    )
    db.commit()
    return UnreadCountOut(unread_count=0)
