"""Phase 3: money logic. The most important tests in the project."""
import threading
import uuid
from decimal import Decimal

import pytest
from sqlalchemy import func, select

from app.config import settings
from app.database import SessionLocal
from app.errors import AppError
from app.models import Notification, Transaction, User, Wallet
from app.services import transfer_service
from tests.helpers import PIN, balance_of, login_header, make_user

A, B, C = "+249911111111", "+249922222222", "+249933333333"


def err(r):
    return r.json()["error"]


def send(client, h, phone, amount, pin=PIN, **extra):
    return client.post("/transfers/phone", json={"phone": phone, "amount": amount, "pin": pin, **extra}, headers=h)


def total_money() -> Decimal:
    with SessionLocal() as s:
        return s.scalar(select(func.sum(Wallet.balance)))


@pytest.fixture
def two_users(client):
    make_user(A, "Ahmed Hassan", "1000.00")
    make_user(B, "Fatima Osman", "500.00", language="ar")
    return login_header(client, A)


# ---------- happy path ----------
def test_send_money(client, two_users):
    r = send(client, two_users, "0922222222", "250.50", note="  lunch   money ")
    assert r.status_code == 201, r.text
    d = r.json()
    assert d["direction"] == "out" and d["amount"] == "250.50" and d["fee"] == "0.00"
    assert d["receiver_name"] == "Fatima Osman" and d["note"] == "lunch money"
    assert d["balance_after"] == "749.50"
    assert d["reference"].startswith("SP-")
    assert balance_of(A) == Decimal("749.50")
    assert balance_of(B) == Decimal("750.50")


def test_both_sides_notified_in_own_language(client, two_users):
    send(client, two_users, B, "100")
    with SessionLocal() as s:
        msgs = dict(s.execute(
            select(User.phone_number, Notification.message).join(User, User.user_id == Notification.user_id)
        ).all())
    assert msgs[A] == "You sent 100.00 SDG to Fatima Osman."
    assert msgs[B] == "استلمت 100.00 جنيه من Ahmed Hassan."


def test_lookup_shows_name(client, two_users):
    r = client.get("/users/lookup", params={"phone": "0922222222"}, headers=two_users)
    assert r.json() == {"full_name": "Fatima Osman", "phone_local": "0922222222", "is_merchant": False}


def test_lookup_errors(client, two_users):
    assert err(client.get("/users/lookup", params={"phone": "0999999999"}, headers=two_users))["code"] == "RECIPIENT_NOT_FOUND"
    assert err(client.get("/users/lookup", params={"phone": "0911111111"}, headers=two_users))["code"] == "CANNOT_SEND_TO_SELF"
    assert err(client.get("/users/lookup", params={"phone": "123"}, headers=two_users))["code"] == "INVALID_PHONE"


def test_cannot_send_to_system_account(client, two_users):
    make_user(C, "SudaPay Revenue", "0", role="system")
    r = send(client, two_users, C, "10")
    assert err(r)["code"] == "RECIPIENT_NOT_FOUND"


# ---------- rules ----------
def test_insufficient_balance_moves_nothing(client, two_users):
    r = send(client, two_users, B, "1000.01")
    assert r.status_code == 400 and err(r)["code"] == "INSUFFICIENT_BALANCE"
    assert balance_of(A) == Decimal("1000.00") and balance_of(B) == Decimal("500.00")
    with SessionLocal() as s:
        assert s.scalar(select(func.count()).select_from(Transaction)) == 0


def test_exact_balance_can_be_sent(client, two_users):
    assert send(client, two_users, B, "1000.00").status_code == 201
    assert balance_of(A) == Decimal("0.00")


def test_self_transfer_blocked(client, two_users):
    r = send(client, two_users, A, "10")
    assert err(r)["code"] == "CANNOT_SEND_TO_SELF"


def test_self_transfer_blocked_in_service_too(two_users):
    with SessionLocal() as s:
        w = s.scalar(select(Wallet.wallet_id).join(User).where(User.phone_number == A))
        with pytest.raises(AppError) as e:
            transfer_service.transfer(s, sender_wallet_id=w, receiver_wallet_id=w,
                                      amount=Decimal("1"), tx_type="phone_transfer")
        assert e.value.code == "CANNOT_SEND_TO_SELF"


def test_wrong_pin_moves_nothing_and_locks(client, two_users):
    for left in (4, 3, 2, 1):
        r = send(client, two_users, B, "10", pin="999990")
        assert err(r)["code"] == "PIN_INVALID" and err(r)["attempts_left"] == left
    r = send(client, two_users, B, "10", pin="999990")
    assert err(r)["code"] == "PIN_LOCKED"
    r = send(client, two_users, B, "10")  # right PIN, still locked
    assert err(r)["code"] == "PIN_LOCKED"
    assert balance_of(A) == Decimal("1000.00")


@pytest.mark.parametrize("amount,code", [
    ("0", "VALIDATION_ERROR"), ("-5", "VALIDATION_ERROR"), ("10.001", "VALIDATION_ERROR"),
    ("abc", "VALIDATION_ERROR"), ("0.50", "AMOUNT_TOO_SMALL"), ("500000.01", "AMOUNT_TOO_LARGE"),
])
def test_amount_validation(client, two_users, amount, code):
    assert err(send(client, two_users, B, amount))["code"] == code


def test_note_too_long(client, two_users):
    r = send(client, two_users, B, "10", note="x" * 141)
    assert r.status_code == 422


def test_frozen_sender(client):
    make_user(A, "Ahmed Hassan", "1000", active=False)
    make_user(B, "Fatima Osman", "0")
    r = send(client, login_header(client, A), B, "10")
    assert r.status_code == 403 and err(r)["code"] == "WALLET_FROZEN"


def test_frozen_receiver(client, two_users):
    make_user(C, "Frozen Person", "0", active=False)
    r = send(client, two_users, C, "10")
    assert err(r)["code"] == "RECIPIENT_UNAVAILABLE"
    assert balance_of(A) == Decimal("1000.00")


def test_daily_limit(client, monkeypatch):
    monkeypatch.setattr(settings, "DAILY_SEND_LIMIT", Decimal("300.00"))
    make_user(A, "Ahmed Hassan", "1000")
    make_user(B, "Fatima Osman", "0")
    h = login_header(client, A)
    assert send(client, h, B, "200").status_code == 201
    r = send(client, h, B, "150")
    assert err(r)["code"] == "DAILY_LIMIT_EXCEEDED" and err(r)["remaining"] == "100.00"
    assert send(client, h, B, "100").status_code == 201


def test_double_request_pays_once(client, two_users):
    ref = str(uuid.uuid4())
    r1 = send(client, two_users, B, "100", client_ref=ref)
    r2 = send(client, two_users, B, "100", client_ref=ref)
    assert r1.status_code == r2.status_code == 201
    assert r1.json()["transaction_id"] == r2.json()["transaction_id"]
    assert balance_of(A) == Decimal("900.00")


def test_fee_goes_to_revenue_wallet(monkeypatch, two_users):
    monkeypatch.setattr(settings, "MERCHANT_FEE_PERCENT", Decimal("1.0"))
    M = "+249955555555"
    make_user(M, "Al-Amal Market", "0", is_merchant=True)
    make_user(C, "SudaPay Revenue", "0", role="system")
    before = total_money()
    with SessionLocal() as s:
        ids = dict(s.execute(select(User.phone_number, Wallet.wallet_id).join(Wallet)).all())
        tx = transfer_service.transfer(s, sender_wallet_id=ids[A], receiver_wallet_id=ids[M],
                                       amount=Decimal("200.00"), tx_type="qr_payment")
        assert tx.fee == Decimal("2.00")
    assert balance_of(A) == Decimal("800.00")
    assert balance_of(M) == Decimal("198.00")
    assert balance_of(C) == Decimal("2.00")
    assert total_money() == before  # money is never created or lost


def test_qr_payment_to_a_person_has_no_fee(monkeypatch, two_users):
    monkeypatch.setattr(settings, "MERCHANT_FEE_PERCENT", Decimal("1.0"))
    with SessionLocal() as s:
        ids = dict(s.execute(select(User.phone_number, Wallet.wallet_id).join(Wallet)).all())
        tx = transfer_service.transfer(s, sender_wallet_id=ids[A], receiver_wallet_id=ids[B],
                                       amount=Decimal("200.00"), tx_type="qr_payment")
        assert tx.fee == Decimal("0.00")


def test_phone_transfers_have_no_fee(monkeypatch, client, two_users):
    monkeypatch.setattr(settings, "MERCHANT_FEE_PERCENT", Decimal("1.0"))
    assert send(client, two_users, B, "100").json()["fee"] == "0.00"


def test_database_blocks_negative_balance(two_users):
    """Even if the code had a bug, the CHECK (balance >= 0) stops it."""
    from sqlalchemy.exc import IntegrityError
    with SessionLocal() as s:
        w = s.scalar(select(Wallet).join(User).where(User.phone_number == A))
        w.balance = Decimal("-1")
        with pytest.raises(IntegrityError):
            s.commit()


# ---------- concurrency ----------
def _run_parallel(jobs):
    errors, results = [], []

    def worker(fn):
        try:
            results.append(fn())
        except AppError as e:
            errors.append(e.code)
        except Exception as e:  # noqa: BLE001
            errors.append(repr(e))

    threads = [threading.Thread(target=worker, args=(j,)) for j in jobs]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    return results, errors


def _wallet_ids():
    with SessionLocal() as s:
        return dict(s.execute(select(User.phone_number, Wallet.wallet_id).join(Wallet)).all())


def _pay(sender, receiver, amount):
    def job():
        with SessionLocal() as s:
            return transfer_service.transfer(
                s, sender_wallet_id=sender, receiver_wallet_id=receiver,
                amount=Decimal(amount), tx_type="phone_transfer",
            ).transaction_id
    return job


def test_concurrent_spending_never_goes_negative():
    """10 payments of 300 at the same moment from a wallet with 1000: only 3 can succeed."""
    make_user(A, "Ahmed Hassan", "1000")
    make_user(B, "Fatima Osman", "0")
    ids = _wallet_ids()
    results, errors = _run_parallel([_pay(ids[A], ids[B], "300") for _ in range(10)])
    assert len(results) == 3
    assert errors.count("INSUFFICIENT_BALANCE") == 7
    assert balance_of(A) == Decimal("100.00")
    assert balance_of(B) == Decimal("900.00")


def test_opposite_transfers_do_not_deadlock():
    """A->B and B->A many times in parallel. Fixed lock order means no deadlock."""
    make_user(A, "Ahmed Hassan", "5000")
    make_user(B, "Fatima Osman", "5000")
    ids = _wallet_ids()
    jobs = []
    for _ in range(15):
        jobs.append(_pay(ids[A], ids[B], "10"))
        jobs.append(_pay(ids[B], ids[A], "10"))
    results, errors = _run_parallel(jobs)
    assert errors == []
    assert len(results) == 30
    assert balance_of(A) + balance_of(B) == Decimal("10000.00")
    assert balance_of(A) == Decimal("5000.00")
