"""SMS Transfer (like M-Pesa / MTN MoMo) for phones without internet.

The user sends a text to the SudaPay shortcode (7000):
    SEND <amount> <phone> <PIN>     e.g. SEND 500 0912345678 482915
    BAL <PIN>
    HELP
The server reads the text, calls THE SAME transfer service as the app,
and answers with a reply SMS. Everything is saved in sms_messages.

Security note: the PIN travels inside the SMS text. SMS is not encrypted
end to end, so this is weaker than the app. Real mobile money uses USSD
sessions for this reason. We never store the PIN: it is replaced with ****
before the message is saved.
"""
import re
from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.errors import AppError
from app.messages import TEXTS, money, sms_error, t
from app.models import SmsMessage, User
from app.services import transaction_service, transfer_service
from app.services.auth_service import check_pin

SEND_RE = re.compile(r"^SEND\s+(\S+)\s+(\S+)\s+(\d{6})$", re.IGNORECASE)
BAL_RE = re.compile(r"^BAL\s+(\d{6})$", re.IGNORECASE)


def mask_pin(body: str) -> str:
    """Hide the PIN before saving: 'SEND 500 0912345678 482915' -> 'SEND 500 0912345678 ******'."""
    text = body.strip()
    if SEND_RE.match(text) or BAL_RE.match(text):
        return re.sub(r"\d{6}$", "******", text)
    return text


def _save(db: Session, phone: str, direction: str, body: str) -> None:
    db.add(SmsMessage(phone=phone, direction=direction, body=body))


def handle_inbound(db: Session, phone: str, body: str) -> str:
    """Process one incoming SMS and return the reply text."""
    _save(db, phone, "in", mask_pin(body))
    db.commit()

    reply = _process(db, phone, " ".join(body.split()))

    _save(db, phone, "out", reply)
    db.commit()
    return reply


def _process(db: Session, phone: str, text: str) -> str:
    user = db.scalar(select(User).where(User.phone_number == phone))
    if user is None or user.wallet is None or user.role in ("system", "biller"):
        return sms_error("NOT_REGISTERED", "ar") + " / " + sms_error("NOT_REGISTERED", "en")
    lang = user.language

    if text.upper() == "HELP":
        return t("sms_help", lang)

    try:
        m = BAL_RE.match(text)
        if m:
            check_pin(db, user, m.group(1))
            db.refresh(user.wallet)
            return t("sms_balance", lang, balance=money(user.wallet.balance))

        m = SEND_RE.match(text)
        if m:
            raw_amount, raw_phone, pin = m.groups()
            try:
                amount = Decimal(raw_amount.replace(",", ""))
            except InvalidOperation:
                return sms_error("INVALID_AMOUNT", lang)
            if not amount.is_finite() or amount <= 0:  # is_finite first: NaN cannot be compared
                return sms_error("INVALID_AMOUNT", lang)

            tx = transfer_service.send_to_phone(
                db, user, phone=raw_phone, amount=amount, pin=pin, tx_type="sms_transfer"
            )
            receiver = tx.receiver_wallet.user
            ref = transaction_service.reference(tx.transaction_id)
            # The receiver also gets an SMS (they may not have the app open)
            _save(db, receiver.phone_number, "out", t(
                "sms_received", receiver.language, amount=money(tx.amount), name=user.full_name,
                balance=money(tx.receiver_balance_after), ref=ref,
            ))
            return t("sms_sent", lang, amount=money(tx.amount), name=receiver.full_name,
                     balance=money(tx.sender_balance_after), ref=ref)

        return sms_error("BAD_FORMAT", lang)

    except AppError as e:
        db.rollback()
        return sms_error(e.code, lang, **e.extra)


def inbox(db: Session, phone: str, limit: int = 50, codes_only: bool = False) -> list[SmsMessage]:
    """Messages of one phone, newest first (the SudaPay messages screen).

    codes_only: only verification codes from the last 10 minutes. Used when someone
    who is not logged in opens the messages of a number that has an account
    (for example to reset a forgotten password). Balances and payments stay private."""
    q = select(SmsMessage).where(SmsMessage.phone == phone)
    if codes_only:
        since = datetime.now(timezone.utc) - timedelta(minutes=10)
        starts = [TEXTS["otp_sms"][lang].split("{code}")[0] for lang in ("en", "ar")] + ["[email] "]
        q = q.where(SmsMessage.direction == "out", SmsMessage.created_at > since,
                    or_(*[SmsMessage.body.startswith(s) for s in starts]))
    return list(db.scalars(q.order_by(SmsMessage.created_at.desc()).limit(limit)))
