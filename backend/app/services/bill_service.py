"""Bill payments and airtime top-up.

A biller (electricity, water, Zain, MTN, Sudani, ...) is an account with a
wallet. Paying a bill is a normal transfer() from the customer wallet to the
biller wallet, with the meter/account number saved in bill_reference.

In the demo the billers are simulated: no real company receives the money.
For a real launch, each biller is connected by an API from that company,
and this file is the only place that changes.
"""
import re
import secrets
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.errors import AppError
from app.models import Biller, Transaction, User
from app.services import transfer_service
from app.utils.phone import local_format, normalize_phone


def list_billers(db: Session, category: str | None = None) -> list[Biller]:
    q = select(Biller).where(Biller.is_active.is_(True))
    if category:
        q = q.where(Biller.category == category)
    return list(db.scalars(q.order_by(Biller.category, Biller.name_en)))


def _get_biller(db: Session, code: str) -> Biller:
    biller = db.scalar(select(Biller).where(Biller.code == code, Biller.is_active.is_(True)))
    if biller is None:
        raise AppError("BILLER_NOT_FOUND", "This biller is not available.", 404)
    return biller


def _electricity_token() -> str:
    """Prepaid electricity token (20 digits) shown on the receipt, like a real meter."""
    digits = "".join(str(secrets.randbelow(10)) for _ in range(20))
    return "-".join(digits[i:i + 4] for i in range(0, 20, 4))


def pay_bill(
    db: Session, user: User, *, biller_code: str, reference: str, amount: Decimal, pin: str,
    client_ref: str | None = None,
) -> Transaction:
    biller = _get_biller(db, biller_code)
    if biller.category == "telecom":
        raise AppError("USE_AIRTIME", "Use airtime top-up for this operator.")

    reference = re.sub(r"\s", "", reference or "")
    if not re.fullmatch(biller.reference_pattern, reference):
        raise AppError("BILL_REFERENCE_INVALID", f"Enter a valid {biller.reference_label_en.lower()}.",
                       extra={"label_en": biller.reference_label_en, "label_ar": biller.reference_label_ar})

    note = f"Token: {_electricity_token()}" if biller.category == "electricity" else None
    return transfer_service.pay_with_pin(
        db, user, receiver_wallet_id=biller.wallet_id, amount=amount, pin=pin,
        tx_type="bill_payment", note=note, client_ref=client_ref, bill_reference=reference,
    )


def topup_airtime(
    db: Session, user: User, *, operator_code: str, phone: str, amount: Decimal, pin: str,
    client_ref: str | None = None,
) -> Transaction:
    biller = _get_biller(db, operator_code)
    if biller.category != "telecom":
        raise AppError("BILLER_NOT_FOUND", "This is not a mobile operator.", 404)
    normalized = normalize_phone(phone)
    if normalized is None:
        raise AppError("INVALID_PHONE", "Enter a valid mobile number, for example 0912345678 or +60123456789.")
    # each operator has a pattern for its numbers, e.g. Zain: ^\+249 ... Maxis: ^\+60 ...
    if not re.fullmatch(biller.reference_pattern, normalized):
        raise AppError("OPERATOR_NUMBER", "This number does not belong to this operator's country.")

    return transfer_service.pay_with_pin(
        db, user, receiver_wallet_id=biller.wallet_id, amount=amount, pin=pin,
        tx_type="airtime_topup", client_ref=client_ref, bill_reference=local_format(normalized),
    )
