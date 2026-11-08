import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Numeric, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models._common import NOW, PK


class QRCode(Base):
    """A receive code. Personal codes expire after 60 seconds, merchant codes live longer."""

    __tablename__ = "qr_codes"
    __table_args__ = (
        CheckConstraint("amount IS NULL OR amount > 0", name="qr_codes_amount_check"),
    )

    qr_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), **PK)
    wallet_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("wallets.wallet_id", ondelete="CASCADE")
    )
    qr_code: Mapped[str] = mapped_column(Text)
    amount: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))  # None = payer chooses
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), **NOW)
