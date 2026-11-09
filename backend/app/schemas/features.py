"""Schemas for QR, Cash Reload, SMS, bills, requests and admin."""
import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, computed_field, field_validator

from app.config import settings
from app.schemas.common import Phone, Pin
from app.schemas.money import Amount


def _clean_note(v: str | None) -> str | None:
    if v is None:
        return None
    v = " ".join(v.split())
    return v or None


ClientRef = Field(default=None, min_length=8, max_length=64)
Note = Field(default=None, max_length=settings.NOTE_MAX_LENGTH)


# ---------- QR ----------
class MyQrIn(BaseModel):
    amount: Amount | None = None  # optional fixed amount


class QrOut(BaseModel):
    payload: str          # the text to draw inside the QR image
    amount: Decimal | None
    expires_at: datetime
    expires_in: int       # seconds
    owner_name: str
    is_merchant: bool


class QrResolveIn(BaseModel):
    payload: str = Field(min_length=1, max_length=200)


class QrResolveOut(BaseModel):
    """What the payer sees after scanning, before entering the PIN."""
    name: str
    is_merchant: bool
    amount: Decimal | None  # None = payer types the amount
    expires_at: datetime


class PayCodeIn(BaseModel):
    pin: Pin  # the PIN is asked BEFORE the code is shown (the shop sets the amount)


class PayCodeOut(BaseModel):
    payload: str
    expires_in: int  # seconds


class CollectIn(BaseModel):
    """A shop scans the customer's 'Pay at shop' code and takes the amount."""

    payload: str = Field(min_length=1, max_length=200)
    amount: Amount
    note: str | None = Note
    client_ref: str | None = ClientRef

    _note = field_validator("note")(_clean_note)


class QrPayIn(BaseModel):
    payload: str = Field(min_length=1, max_length=200)
    amount: Amount | None = None
    pin: Pin
    note: str | None = Note
    client_ref: str | None = ClientRef

    _note = field_validator("note")(_clean_note)


# ---------- Cash Reload ----------
class VoucherIssueIn(BaseModel):
    amount: Amount
    pin: Pin


class VoucherOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    voucher_id: uuid.UUID
    serial_code: str
    amount: Decimal
    status: str
    expires_at: datetime
    redeemed_at: datetime | None
    created_at: datetime

    @computed_field
    @property
    def serial_display(self) -> str:
        s = self.serial_code
        return "-".join(s[i:i + 4] for i in range(0, 16, 4))


class AgentSummaryOut(BaseModel):
    float_balance: Decimal       # agent wallet balance
    outstanding: Decimal         # active vouchers not yet redeemed
    available: Decimal           # what can still be issued
    vouchers: list[VoucherOut]


class RedeemIn(BaseModel):
    serial: str = Field(min_length=16, max_length=24, examples=["4821-7730-1956-2048"])


# ---------- SMS ----------
class SmsInboundIn(BaseModel):
    from_phone: Phone
    body: str = Field(min_length=1, max_length=160)


class SmsReplyOut(BaseModel):
    reply: str


class SmsOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    sms_id: uuid.UUID
    direction: str
    body: str
    created_at: datetime


# ---------- bills ----------
class BillerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    code: str
    name_en: str
    name_ar: str
    category: str
    reference_label_en: str
    reference_label_ar: str
    reference_pattern: str


class BillPayIn(BaseModel):
    biller_code: str = Field(min_length=1, max_length=20)
    reference: str = Field(min_length=1, max_length=40)
    amount: Amount
    pin: Pin
    client_ref: str | None = ClientRef


class AirtimeIn(BaseModel):
    operator_code: str = Field(min_length=1, max_length=20)
    phone: Phone
    amount: Amount
    pin: Pin
    client_ref: str | None = ClientRef


# ---------- requests ----------
class RequestIn(BaseModel):
    phone: Phone
    amount: Amount
    note: str | None = Note

    _note = field_validator("note")(_clean_note)


class SplitIn(BaseModel):
    phones: list[Phone] = Field(min_length=1, max_length=settings.MAX_SPLIT_PEOPLE)
    total_amount: Amount
    include_me: bool = True
    note: str | None = Note

    _note = field_validator("note")(_clean_note)


class RequestPayIn(BaseModel):
    pin: Pin
    client_ref: str | None = ClientRef


class RequestOut(BaseModel):
    request_id: uuid.UUID
    direction: Literal["incoming", "outgoing"]  # incoming = someone asks me to pay
    counterpart_name: str
    counterpart_phone: str
    amount: Decimal
    note: str | None
    status: str
    group_id: uuid.UUID | None
    transaction_id: uuid.UUID | None
    expires_at: datetime
    created_at: datetime


# ---------- admin ----------
class AdminStatsOut(BaseModel):
    users: int
    merchants: int
    agents: int
    frozen_wallets: int
    customer_money: Decimal       # total in customer + merchant wallets
    agent_float: Decimal
    revenue_balance: Decimal      # SudaPay revenue wallet
    transactions_today: int
    volume_today: Decimal
    fees_total: Decimal
    by_type_today: dict[str, int]


class AdminRoleIn(BaseModel):
    """The owner changes what an account can do."""

    role: Literal["customer", "agent"]
    is_merchant: bool = False


class AdminUserOut(BaseModel):
    user_id: uuid.UUID
    full_name: str
    phone_local: str
    email: str
    role: str
    is_merchant: bool
    is_verified: bool
    wallet_active: bool
    balance: Decimal
    created_at: datetime
