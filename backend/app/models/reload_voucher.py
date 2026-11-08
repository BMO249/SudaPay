import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Numeric, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models._common import NOW, PK


class ReloadVoucher(Base):
    """Cash Reload voucher (migration 002).

    An agent takes cash and gives the user a printed serial code.
    Redeeming the code moves the amount from the agent wallet to the user wallet.
    """

    __tablename__ = "reload_vouchers"
    __table_args__ = (
        CheckConstraint("amount > 0", name="reload_vouchers_amount_check"),
        CheckConstraint(
            "status IN ('active', 'redeemed', 'expired')", name="reload_vouchers_status_check"
        ),
        CheckConstraint(
            "(status = 'redeemed') = (redeemed_at IS NOT NULL)", name="reload_vouchers_check"
        ),
    )

    voucher_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), **PK)
    serial_code: Mapped[str] = mapped_column(String(16), unique=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    agent_wallet_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("wallets.wallet_id")
    )
    status: Mapped[str] = mapped_column(String(10), server_default="active")
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    transaction_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("transactions.transaction_id")
    )
    redeemed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), **NOW)
