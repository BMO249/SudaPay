import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Numeric, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models._common import NOW, PK


class Wallet(Base):
    __tablename__ = "wallets"
    __table_args__ = (
        CheckConstraint("balance >= 0", name="wallets_balance_check"),
        CheckConstraint("currency = 'SDG'", name="wallets_currency_check"),
    )

    wallet_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), **PK)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.user_id", ondelete="CASCADE"), unique=True
    )
    balance: Mapped[Decimal] = mapped_column(Numeric(14, 2), server_default="0")
    currency: Mapped[str] = mapped_column(String(3), server_default="SDG")
    is_active: Mapped[bool] = mapped_column(Boolean, server_default="true")
    # kept correct by the trg_wallets_updated_at trigger in the database
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), **NOW)

    user: Mapped["User"] = relationship(back_populates="wallet")  # noqa: F821
