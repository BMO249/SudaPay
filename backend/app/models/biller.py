import uuid
from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models._common import NOW, PK

BILLER_CATEGORIES = ("electricity", "water", "telecom", "internet", "tv", "education", "government")


class Biller(Base):
    """A company that can be paid as a bill (migration 004).

    Each biller owns a wallet. Paying a bill moves money from the
    customer wallet to the biller wallet with transfer().
    """

    __tablename__ = "billers"
    __table_args__ = (
        CheckConstraint(f"category IN {BILLER_CATEGORIES}", name="billers_category_check"),
    )

    biller_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), **PK)
    wallet_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("wallets.wallet_id"), unique=True
    )
    code: Mapped[str] = mapped_column(String(20), unique=True)
    name_en: Mapped[str] = mapped_column(String(100))
    name_ar: Mapped[str] = mapped_column(String(100))
    category: Mapped[str] = mapped_column(String(20))
    reference_label_en: Mapped[str] = mapped_column(String(60))  # e.g. "Meter number"
    reference_label_ar: Mapped[str] = mapped_column(String(60))
    reference_pattern: Mapped[str] = mapped_column(String(60))   # regex for the reference
    is_active: Mapped[bool] = mapped_column(Boolean, server_default="true")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), **NOW)

    wallet: Mapped["Wallet"] = relationship()  # noqa: F821
