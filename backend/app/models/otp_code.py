import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, SmallInteger, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models._common import NOW, PK


class OtpCode(Base):
    """Registration code. Only the bcrypt hash is stored, never the code itself."""

    __tablename__ = "otp_codes"

    otp_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), **PK)
    phone: Mapped[str] = mapped_column(String(15))
    code_hash: Mapped[str] = mapped_column(Text)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used: Mapped[bool] = mapped_column(Boolean, server_default="false")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), **NOW)
    attempts: Mapped[int] = mapped_column(SmallInteger, server_default="0")  # migration 002
