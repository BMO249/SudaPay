"""THE money movement function. Every payment in SudaPay goes through transfer().

App transfers, QR payments, SMS transfers and Cash Reload all call it,
so the money rules live in exactly one place.

transfer() does everything inside ONE database transaction:
  1. check the amount
  2. lock the wallets (SELECT ... FOR UPDATE), always in the same order
  3. check: not the same wallet, wallets active, enough balance, daily limit
  4. debit sender, credit receiver (minus fee), credit fee to SudaPay
  5. insert the transaction row (with balances after)
  6. insert notifications for both sides
  7. commit
If anything fails, nothing is saved (rollback).

Why the fixed lock order? If A pays B while B pays A at the same moment,
each request could hold one wallet and wait for the other forever (deadlock).
Locking by wallet_id order means both requests lock the same wallet first.
"""
import uuid
from datetime import datetime, timedelta, timezone
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.errors import AppError
from app.messages import money, t
from app.models import Notification, Transaction, User, Wallet
from app.services import auth_service
from app.utils.phone import country_of, normalize_phone

CENT = Decimal("0.01")
# Types started by a customer (count toward the daily limit, need a PIN)
CUSTOMER_TYPES = (
    "phone_transfer", "qr_payment", "sms_transfer",
    "bill_payment", "airtime_topup", "request_payment",
)
# Types where a merchant or biller receives a payment and SudaPay may take a fee
FEE_TYPES = ("qr_payment", "bill_payment", "airtime_topup")
# Accounts that people cannot send money to by phone
NOT_RECIPIENTS = ("system", "biller")  # the owner (admin) has a normal wallet too


# ---------- small helpers ----------
def _start_of_today_utc() -> datetime:
    """Midnight in Sudan, as a UTC time."""
    sudan = timezone(timedelta(hours=settings.TIMEZONE_HOURS))
    now = datetime.now(sudan)
    return now.replace(hour=0, minute=0, second=0, microsecond=0).astimezone(timezone.utc)


def calculate_fee(amount: Decimal, tx_type: str, receiver_is_merchant: bool) -> Decimal:
    """SudaPay fee. Only merchants and billers pay it, on payments made to them.
    Person to person transfers are always free."""
    if tx_type not in FEE_TYPES or not receiver_is_merchant or settings.MERCHANT_FEE_PERCENT <= 0:
        return Decimal("0.00")
    fee = (amount * settings.MERCHANT_FEE_PERCENT / 100).quantize(CENT, ROUND_HALF_UP)
    return fee if fee < amount else Decimal("0.00")


def check_amount(amount: Decimal) -> Decimal:
    if amount != amount.quantize(CENT):
        raise AppError("INVALID_AMOUNT", "Amount can have at most 2 decimal places.")
    if amount < settings.MIN_TRANSFER:
        raise AppError("AMOUNT_TOO_SMALL", f"The minimum amount is {money(settings.MIN_TRANSFER)} SDG.",
                       extra={"min": str(settings.MIN_TRANSFER)})
    if amount > settings.MAX_TRANSFER:
        raise AppError("AMOUNT_TOO_LARGE", f"The maximum amount is {money(settings.MAX_TRANSFER)} SDG.",
                       extra={"max": str(settings.MAX_TRANSFER)})
    return amount


def _lock_wallet(db: Session, wallet_id: uuid.UUID) -> Wallet:
    # populate_existing: read the newest balance from the DB, not an old copy in memory
    wallet = db.scalar(
        select(Wallet)
        .where(Wallet.wallet_id == wallet_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if wallet is None:
        raise AppError("WALLET_NOT_FOUND", "Wallet not found.", 404)
    return wallet


def _revenue_wallet_id(db: Session) -> uuid.UUID:
    wallet_id = db.scalar(
        select(Wallet.wallet_id).join(User).where(User.role == "system").limit(1)
    )
    if wallet_id is None:
        raise AppError("SYSTEM_NOT_READY", "Fees are on but there is no SudaPay revenue wallet.", 500)
    return wallet_id


def _notify(db: Session, user: User, key: str, tx: Transaction, other_name: str, amount: Decimal,
            fee: Decimal = Decimal("0")) -> None:
    text = t(key, user.language, amount=money(amount), name=other_name)
    if fee > 0:
        text += t("fee_note", user.language, fee=money(fee))
    db.add(Notification(user_id=user.user_id, transaction_id=tx.transaction_id, message=text))


def find_by_client_ref(db: Session, sender_wallet_id: uuid.UUID, client_ref: str | None) -> Transaction | None:
    if not client_ref:
        return None
    return db.scalar(
        select(Transaction).where(
            Transaction.sender_wallet_id == sender_wallet_id, Transaction.client_ref == client_ref
        )
    )


# ---------- THE transfer ----------
def transfer(
    db: Session,
    *,
    sender_wallet_id: uuid.UUID,
    receiver_wallet_id: uuid.UUID,
    amount: Decimal,
    tx_type: str,
    note: str | None = None,
    client_ref: str | None = None,
    bill_reference: str | None = None,
    commit: bool = True,
) -> Transaction:
    """Move money from one wallet to another, all or nothing.

    commit=False lets a caller add more changes to the same database
    transaction (Cash Reload marks the voucher used) and then commit.
    """
    try:
        amount = check_amount(Decimal(amount))
        if sender_wallet_id == receiver_wallet_id:
            raise AppError("CANNOT_SEND_TO_SELF", "You cannot send money to yourself.")

        receiver_is_merchant = bool(db.scalar(
            select(User.is_merchant).join(Wallet).where(Wallet.wallet_id == receiver_wallet_id)
        ))
        fee = calculate_fee(amount, tx_type, receiver_is_merchant)
        revenue_id = _revenue_wallet_id(db) if fee > 0 else None

        # 1. lock all wallets we will change, always in wallet_id order
        ids = sorted({sender_wallet_id, receiver_wallet_id} | ({revenue_id} if revenue_id else set()))
        locked = {wid: _lock_wallet(db, wid) for wid in ids}
        sender, receiver = locked[sender_wallet_id], locked[receiver_wallet_id]

        # 2. checks (after locking, so the balance cannot change under us)
        if not sender.is_active:
            raise AppError("WALLET_FROZEN", "Your wallet is frozen. Please contact support.", 403)
        if not receiver.is_active:
            raise AppError("RECIPIENT_UNAVAILABLE", "This recipient cannot receive money right now.")
        if sender.balance < amount:
            raise AppError("INSUFFICIENT_BALANCE", "Your balance is not enough for this payment.",
                           extra={"balance": str(sender.balance)})
        if tx_type in CUSTOMER_TYPES:
            sent_today = db.scalar(
                select(func.coalesce(func.sum(Transaction.amount), 0)).where(
                    Transaction.sender_wallet_id == sender_wallet_id,
                    Transaction.type.in_(CUSTOMER_TYPES),
                    Transaction.status == "completed",
                    Transaction.created_at >= _start_of_today_utc(),
                )
            )
            if sent_today + amount > settings.DAILY_SEND_LIMIT:
                raise AppError(
                    "DAILY_LIMIT_EXCEEDED", "This payment is over your daily limit.",
                    extra={"limit": str(settings.DAILY_SEND_LIMIT),
                           "remaining": str(max(Decimal(0), settings.DAILY_SEND_LIMIT - sent_today))},
                )

        # 3. move the money
        sender.balance -= amount
        receiver.balance += amount - fee
        if revenue_id:
            locked[revenue_id].balance += fee

        # 4. the record
        tx = Transaction(
            transaction_id=uuid.uuid4(),
            sender_wallet_id=sender_wallet_id,
            receiver_wallet_id=receiver_wallet_id,
            amount=amount,
            fee=fee,
            type=tx_type,
            status="completed",
            note=note,
            client_ref=client_ref,
            bill_reference=bill_reference,
            sender_balance_after=sender.balance,
            receiver_balance_after=receiver.balance,
        )
        db.add(tx)
        db.flush()  # the database checks all its constraints here

        # 5. notifications for both sides, each in their own language
        sender_user, receiver_user = sender.user, receiver.user
        _notify(db, sender_user, f"{tx_type}_sent", tx, receiver_user.full_name, amount)
        _notify(db, receiver_user, f"{tx_type}_received", tx, sender_user.full_name, amount - fee, fee)

        if commit:
            db.commit()
        return tx

    except IntegrityError:
        db.rollback()
        # Same client_ref sent twice at the same moment: return the first payment.
        existing = find_by_client_ref(db, sender_wallet_id, client_ref)
        if existing is not None:
            return existing
        raise AppError("TRANSFER_FAILED", "The payment could not be completed. No money was moved.", 409)
    except Exception:
        db.rollback()
        raise


# ---------- send to a phone number (app) ----------
def find_recipient(db: Session, sender: User, raw_phone: str) -> User:
    """The user who will receive money. Used to show the name before paying."""
    # a local number like 0123456789 is read in the sender's country (matters for SMS)
    phone = normalize_phone(raw_phone, country_of(sender.phone_number))
    if phone is None:
        raise AppError("INVALID_PHONE", "Enter a valid mobile number, for example 0912345678 or +60123456789.")
    if phone == sender.phone_number:
        raise AppError("CANNOT_SEND_TO_SELF", "You cannot send money to yourself.")
    receiver = db.scalar(select(User).where(User.phone_number == phone))
    if receiver is None or receiver.role in NOT_RECIPIENTS or receiver.wallet is None:
        raise AppError("RECIPIENT_NOT_FOUND", "No SudaPay account uses this phone number.", 404)
    return receiver


def pay_with_pin(
    db: Session, sender: User, *, receiver_wallet_id: uuid.UUID, amount: Decimal, pin: str,
    tx_type: str, note: str | None = None, client_ref: str | None = None,
    bill_reference: str | None = None, commit: bool = True,
) -> Transaction:
    """A payment started by a customer: retry check, amount check, PIN, then transfer().
    Phone transfers, QR, bills, airtime and requests all use this."""
    # Same request again (bad network, double tap): return the first result, move nothing.
    existing = find_by_client_ref(db, sender.wallet.wallet_id, client_ref)
    if existing is not None:
        return existing

    check_amount(amount)
    auth_service.check_pin(db, sender, pin)  # locks after 5 wrong tries

    return transfer(
        db,
        sender_wallet_id=sender.wallet.wallet_id,
        receiver_wallet_id=receiver_wallet_id,
        amount=amount,
        tx_type=tx_type,
        note=note,
        client_ref=client_ref,
        bill_reference=bill_reference,
        commit=commit,
    )


def send_to_phone(
    db: Session, sender: User, *, phone: str, amount: Decimal, pin: str,
    note: str | None = None, client_ref: str | None = None, tx_type: str = "phone_transfer",
) -> Transaction:
    existing = find_by_client_ref(db, sender.wallet.wallet_id, client_ref)
    if existing is not None:
        return existing
    receiver = find_recipient(db, sender, phone)
    return pay_with_pin(
        db, sender, receiver_wallet_id=receiver.wallet.wallet_id, amount=amount, pin=pin,
        tx_type=tx_type, note=note, client_ref=client_ref,
    )
