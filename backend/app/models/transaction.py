import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Numeric, String, Text, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models._common import NOW, PK

TX_TYPES = (
    "phone_transfer", "qr_payment", "sms_transfer", "cash_reload",
    "bill_payment", "airtime_topup", "request_payment",
)
TX_STATUSES = ("completed", "pending", "failed")


class Transaction(Base):
    """One row per money movement: sender wallet -> receiver wallet."""

    __tablename__ = "transactions"
    __table_args__ = (
        CheckConstraint("amount > 0", name="transactions_amount_check"),
        CheckConstraint(f"type IN {TX_TYPES}", name="transactions_type_check"),
        CheckConstraint(f"status IN {TX_STATUSES}", name="transactions_status_check"),
        CheckConstraint("sender_wallet_id <> receiver_wallet_id", name="transactions_check"),
        CheckConstraint("fee >= 0 AND fee < amount", name="transactions_fee_check"),
        Index(
            "uq_tx_client_ref", "sender_wallet_id", "client_ref", unique=True,
            postgresql_where=text("client_ref IS NOT NULL"),
        ),
    )

    transaction_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), **PK)
    sender_wallet_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("wallets.wallet_id")
    )
    receiver_wallet_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("wallets.wallet_id")
    )
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    type: Mapped[str] = mapped_column(String(20))
    status: Mapped[str] = mapped_column(String(10), server_default="pending")
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), **NOW)

    # migration 003
    fee: Mapped[Decimal] = mapped_column(Numeric(14, 2), server_default="0")  # paid by receiver
    sender_balance_after: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    receiver_balance_after: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    client_ref: Mapped[str | None] = mapped_column(String(64))  # stops double payments
    bill_reference: Mapped[str | None] = mapped_column(String(40))  # meter/account/phone (004)

    sender_wallet: Mapped["Wallet"] = relationship(foreign_keys=[sender_wallet_id])  # noqa: F821
    receiver_wallet: Mapped["Wallet"] = relationship(foreign_keys=[receiver_wallet_id])  # noqa: F821
