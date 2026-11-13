"""Saved contacts and favourite recipients (migration 007)."""
import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models._common import NOW


class SavedContact(Base):
    """A SudaPay user the owner picked from the phone's contacts, with the owner's own name for them."""
    __tablename__ = "saved_contacts"
    __table_args__ = (CheckConstraint("owner_user_id <> contact_user_id", name="saved_contacts_not_self"),)

    owner_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.user_id", ondelete="CASCADE"), primary_key=True)
    contact_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.user_id", ondelete="CASCADE"), primary_key=True)
    display_name: Mapped[str] = mapped_column(String(100))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), **NOW)


class FavouriteRecipient(Base):
    """A person the owner marked with a star on the Transfer screen."""
    __tablename__ = "favourite_recipients"
    __table_args__ = (CheckConstraint("owner_user_id <> contact_user_id", name="favourite_recipients_not_self"),)

    owner_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.user_id", ondelete="CASCADE"), primary_key=True)
    contact_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.user_id", ondelete="CASCADE"), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), **NOW)
