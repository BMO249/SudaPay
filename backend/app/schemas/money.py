"""Wallet, transfer, transaction and notification schemas.

Money is sent and returned as a decimal string, e.g. "1500.00",
so no value is ever rounded by floating point numbers.
"""
import uuid
from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.config import settings
from app.schemas.common import Phone, Pin

# > 0, at most 12 digits before the point and 2 after
Amount = Annotated[Decimal, Field(gt=0, max_digits=14, decimal_places=2)]


# ---------- wallet ----------
class WalletOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    wallet_id: uuid.UUID
    balance: Decimal
    currency: str
    is_active: bool
    updated_at: datetime


# ---------- recipient ----------
class RecipientOut(BaseModel):
    full_name: str
    phone_local: str
    is_merchant: bool


# ---------- transfer ----------
class PhoneTransferIn(BaseModel):
    phone: Phone
    amount: Amount
    pin: Pin
    note: str | None = Field(default=None, max_length=settings.NOTE_MAX_LENGTH)
    # Unique id made by the app for this payment (e.g. a UUID).
    # If the same request arrives twice, the payment runs only once.
    client_ref: str | None = Field(default=None, min_length=8, max_length=64)

    @field_validator("note")
    @classmethod
    def clean_note(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = " ".join(v.split())
        return v or None


# ---------- transactions ----------
Direction = Literal["in", "out"]


class TransactionItem(BaseModel):
    """One row in the history list, seen from the current user's side."""

    transaction_id: uuid.UUID
    reference: str
    type: str
    status: str
    direction: Direction
    amount: Decimal
    fee: Decimal
    counterpart_name: str
    counterpart_phone: str
    counterpart_is_merchant: bool
    note: str | None
    created_at: datetime


class TransactionDetail(TransactionItem):
    """Full details for the receipt screen."""

    sender_name: str
    sender_phone: str
    receiver_name: str
    receiver_phone: str
    net_amount: Decimal  # what the receiver got (amount - fee)
    balance_after: Decimal | None  # my balance right after this transaction


class TransactionPage(BaseModel):
    items: list[TransactionItem]
    next_before: datetime | None  # pass as ?before= to load older items


class RecentRecipient(BaseModel):
    full_name: str
    phone_local: str
    last_sent_at: datetime


class OverviewOut(BaseModel):
    """Everything the dashboard needs in one request."""

    wallet: WalletOut
    recent_transactions: list[TransactionItem]
    unread_notifications: int


# ---------- notifications ----------
class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    notification_id: uuid.UUID
    transaction_id: uuid.UUID | None
    message: str
    is_read: bool
    created_at: datetime


class NotificationPage(BaseModel):
    items: list[NotificationOut]
    unread_count: int


class UnreadCountOut(BaseModel):
    unread_count: int
