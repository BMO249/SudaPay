import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Numeric, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models._common import NOW, PK

REQUEST_STATUSES = ("pending", "paid", "declined", "cancelled", "expired")


class MoneyRequest(Base):
    """'Please pay me X' from a requester to a payer (migration 004).

    A split bill is several requests with the same group_id.
    """

    __tablename__ = "money_requests"
    __table_args__ = (
        CheckConstraint("amount > 0", name="money_requests_amount_check"),
        CheckConstraint(f"status IN {REQUEST_STATUSES}", name="money_requests_status_check"),
        CheckConstraint("requester_id <> payer_id", name="money_requests_check"),
        CheckConstraint("(status = 'paid') = (transaction_id IS NOT NULL)", name="money_requests_check1"),
    )

    request_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), **PK)
    requester_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.user_id", ondelete="CASCADE")
    )
    payer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.user_id", ondelete="CASCADE")
    )
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    note: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(10), server_default="pending")
    group_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    transaction_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("transactions.transaction_id")
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), **NOW)

    requester: Mapped["User"] = relationship(foreign_keys=[requester_id])  # noqa: F821
    payer: Mapped["User"] = relationship(foreign_keys=[payer_id])  # noqa: F821
