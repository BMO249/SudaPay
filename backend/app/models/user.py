import uuid
from datetime import date, datetime

from sqlalchemy import Boolean, CheckConstraint, Date, DateTime, SmallInteger, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models._common import NOW, PK


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("id_type IN ('passport', 'national_id')", name="users_id_type_check"),
        CheckConstraint("language IN ('ar', 'en')", name="users_language_check"),
        CheckConstraint(
            "role IN ('customer', 'agent', 'admin', 'system', 'biller')", name="users_role_check"
        ),
        CheckConstraint("kyc_status IN ('verified', 'skipped')", name="users_kyc_status_check"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), **PK)
    phone_number: Mapped[str] = mapped_column(String(15), unique=True)
    full_name: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(120), unique=True)
    date_of_birth: Mapped[date] = mapped_column(Date)
    nationality: Mapped[str] = mapped_column(String(60))
    id_type: Mapped[str] = mapped_column(String(20))
    password_hash: Mapped[str] = mapped_column(Text)
    pin_hash: Mapped[str] = mapped_column(Text)
    language: Mapped[str] = mapped_column(String(2), server_default="ar")
    is_verified: Mapped[bool] = mapped_column(Boolean, server_default="false")
    is_merchant: Mapped[bool] = mapped_column(Boolean, server_default="false")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), **NOW)

    # lock after wrong tries (migration 002)
    failed_pin_attempts: Mapped[int] = mapped_column(SmallInteger, server_default="0")
    pin_locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    failed_login_attempts: Mapped[int] = mapped_column(SmallInteger, server_default="0")
    login_locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    # customer | agent (cash reload) | admin (owner dashboard) | system (revenue) | biller
    role: Mapped[str] = mapped_column(String(10), server_default="customer")  # migration 003

    # verified | skipped ("Skip for now" on the ID photo / selfie step, migration 006)
    kyc_status: Mapped[str] = mapped_column(String(10), server_default="verified")

    wallet: Mapped["Wallet"] = relationship(back_populates="user", uselist=False)  # noqa: F821
