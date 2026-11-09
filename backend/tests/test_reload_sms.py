"""Phase 4: Cash Reload vouchers and SMS Transfer."""
import threading
from decimal import Decimal

from sqlalchemy import select

from app.database import SessionLocal
from app.errors import AppError
from app.models import ReloadVoucher, SmsMessage, Transaction, User
from app.services import reload_service
from tests.helpers import PIN, balance_of, login_header, make_user

A, B, G = "+249911111111", "+249922222222", "+249977777777"


def err(r):
    return r.json()["error"]


# ---------- Cash Reload ----------
def setup_agent(client, float_="10000"):
    make_user(A, "Ahmed Hassan", "0")
    make_user(G, "Souq Agent", float_, role="agent")
    return login_header(client, A), login_header(client, G)


def test_issue_and_redeem_voucher(client):
    ha, hg = setup_agent(client)
    v = client.post("/agent/vouchers", json={"amount": "2500", "pin": PIN}, headers=hg).json()
    assert len(v["serial_code"]) == 16 and v["status"] == "active"
    assert v["serial_display"].count("-") == 3

    s = client.get("/agent/summary", headers=hg).json()
    assert s["outstanding"] == "2500.00" and s["available"] == "7500.00"

    r = client.post("/reload/redeem", json={"serial": v["serial_display"]}, headers=ha)
    assert r.status_code == 201, r.text
    assert r.json()["type"] == "cash_reload" and r.json()["direction"] == "in"
    assert balance_of(A) == Decimal("2500.00") and balance_of(G) == Decimal("7500.00")

    # used once only
    r = client.post("/reload/redeem", json={"serial": v["serial_code"]}, headers=ha)
    assert err(r)["code"] == "VOUCHER_USED"


def test_voucher_errors(client):
    ha, hg = setup_agent(client)
    assert err(client.post("/reload/redeem", json={"serial": "1234-5678-9012-3456"}, headers=ha))["code"] == "VOUCHER_INVALID"
    assert err(client.post("/reload/redeem", json={"serial": "1234-5678-9012-345x"}, headers=ha))["code"] == "VOUCHER_FORMAT"
    # customers cannot issue vouchers
    assert client.post("/agent/vouchers", json={"amount": "500", "pin": PIN}, headers=ha).status_code == 403


def test_agent_float_covers_all_vouchers(client):
    _, hg = setup_agent(client, "1000")
    assert client.post("/agent/vouchers", json={"amount": "600", "pin": PIN}, headers=hg).status_code == 201
    r = client.post("/agent/vouchers", json={"amount": "600", "pin": PIN}, headers=hg)
    assert err(r)["code"] == "AGENT_FLOAT_LOW"


def test_expired_voucher(client):
    from datetime import datetime, timedelta, timezone
    ha, hg = setup_agent(client)
    v = client.post("/agent/vouchers", json={"amount": "500", "pin": PIN}, headers=hg).json()
    with SessionLocal() as s:
        s.get(ReloadVoucher, v["voucher_id"]).expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
        s.commit()
    assert err(client.post("/reload/redeem", json={"serial": v["serial_code"]}, headers=ha))["code"] == "VOUCHER_EXPIRED"
    assert balance_of(A) == Decimal("0.00")


def test_voucher_redeemed_once_under_race(client):
    """Two people type the same code at the same moment: only one gets the money."""
    _, hg = setup_agent(client)
    make_user(B, "Fatima Osman", "0")
    serial = client.post("/agent/vouchers", json={"amount": "1000", "pin": PIN}, headers=hg).json()["serial_code"]

    results, errors = [], []

    def go(phone):
        with SessionLocal() as s:
            user = s.scalar(select(User).where(User.phone_number == phone))
            try:
                results.append(reload_service.redeem(s, user, serial).transaction_id)
            except AppError as e:
                errors.append(e.code)

    threads = [threading.Thread(target=go, args=(p,)) for p in (A, B, A, B)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert len(results) == 1 and errors.count("VOUCHER_USED") == 3
    assert balance_of(A) + balance_of(B) == Decimal("1000.00")


# ---------- SMS ----------
def sms(client, phone, body):
    r = client.post("/sms/inbound", json={"from_phone": phone, "body": body})
    assert r.status_code == 200, r.text
    return r.json()["reply"]


def setup_sms():
    make_user(A, "Ahmed Hassan", "1000")
    make_user(B, "Fatima Osman", "0", language="ar")


def test_sms_send(client):
    setup_sms()
    reply = sms(client, "0911111111", "send 250 0922222222 " + PIN)
    assert reply.startswith("SudaPay: You sent 250.00 SDG to Fatima Osman. Balance: 750.00 SDG. Ref: SP-")
    assert balance_of(B) == Decimal("250.00")
    with SessionLocal() as s:
        tx = s.scalar(select(Transaction))
        assert tx.type == "sms_transfer"
        # the receiver got an SMS in Arabic
        body = s.scalar(select(SmsMessage.body).where(SmsMessage.phone == B))
        assert body.startswith("SudaPay: استلمت 250.00 جنيه من Ahmed Hassan")


def test_sms_pin_is_never_stored(client):
    setup_sms()
    sms(client, "0911111111", f"SEND 10 0922222222 {PIN}")
    sms(client, "0911111111", f"BAL {PIN}")
    with SessionLocal() as s:
        bodies = s.scalars(select(SmsMessage.body)).all()
    assert all(PIN not in b for b in bodies)
    assert "SEND 10 0922222222 ******" in bodies and "BAL ******" in bodies


def test_sms_balance_help_and_errors(client):
    setup_sms()
    assert sms(client, A, f"BAL {PIN}") == "SudaPay: Your balance is 1,000.00 SDG."
    assert "SEND <amount> <phone> <PIN>" in sms(client, A, "help")
    assert sms(client, A, "hello") == "SudaPay: Wrong format. Send HELP to see the commands."
    assert sms(client, A, "SEND 5000 0922222222 " + PIN) == "SudaPay: Your balance is not enough."
    assert sms(client, A, "SEND 10 0999999999 " + PIN) == "SudaPay: No SudaPay account uses that number."
    assert sms(client, A, "SEND 10 0911111111 " + PIN) == "SudaPay: You cannot send money to yourself."
    assert sms(client, A, "SEND abc 0922222222 " + PIN) == "SudaPay: The amount is not valid."
    assert sms(client, A, "SEND NaN 0922222222 " + PIN) == "SudaPay: The amount is not valid."
    assert sms(client, A, "SEND 10 0922222222 999990") == "SudaPay: Wrong PIN. 4 tries left."
    assert balance_of(A) == Decimal("1000.00")


def test_sms_from_unknown_number(client):
    reply = sms(client, "0988888888", "BAL 123456")
    assert "Register in the app first" in reply


def test_sms_inbox(client):
    setup_sms()
    sms(client, A, f"BAL {PIN}")
    box = client.get("/sms/inbox", params={"phone": "0911111111"}, headers=login_header(client, A)).json()
    assert [m["direction"] for m in box] == ["out", "in"]


def test_sms_simulator_can_be_turned_off(client, monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, "SMS_SIMULATOR_ENABLED", False)
    assert client.get("/sms/inbox", params={"phone": A}).status_code == 404
