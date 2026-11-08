import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models._common import NOW, PK


class SmsMessage(Base):
    """SMS Simulator. 'in' = phone to SudaPay shortcode, 'out' = SudaPay to phone."""

    __tablename__ = "sms_messages"
    __table_args__ = (
        CheckConstraint("direction IN ('in', 'out')", name="sms_messages_direction_check"),
    )

    sms_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), **PK)
    phone: Mapped[str] = mapped_column(String(15))
    direction: Mapped[str] = mapped_column(String(3))
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), **NOW)
