"""Phase 4: QR receive and pay."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import update

from app.database import SessionLocal
from app.models import QRCode
from tests.helpers import PIN, balance_of, login_header, make_user

A, B, M = "+249911111111", "+249922222222", "+249955555555"


def err(r):
    return r.json()["error"]


def setup(client):
    make_user(A, "Ahmed Hassan", "1000")
    make_user(B, "Fatima Osman", "100")
    make_user(M, "Al-Amal Market", "0", is_merchant=True)
    return login_header(client, A), login_header(client, B), login_header(client, M)


def test_my_qr_is_static(client):
    ha, hb, _ = setup(client)
    q1 = client.post("/qr/my", json={}, headers=hb).json()
    q2 = client.post("/qr/my", json={}, headers=hb).json()
    assert q1["payload"].startswith("SUDAPAY:1:") and q1["payload"] == q2["payload"]  # same code every time
    assert q1["expires_in"] > 365 * 24 * 3600
    assert "Fatima" not in q1["payload"] and "+249" not in q1["payload"]  # no personal data inside
    # other users get their own code
    assert client.post("/qr/my", json={}, headers=ha).json()["payload"] != q1["payload"]


def test_static_qr_can_be_paid_many_times(client):
    ha, hb, _ = setup(client)
    qr = client.post("/qr/my", json={}, headers=hb).json()
    for _ in range(3):
        r = client.post("/qr/pay", json={"payload": qr["payload"], "amount": "10", "pin": PIN}, headers=ha)
        assert r.status_code == 201, r.text
    assert balance_of(B) == Decimal("130.00")


def test_qr_with_amount_is_new_and_lasts_15_minutes(client):
    ha, hb, _ = setup(client)
    static = client.post("/qr/my", json={}, headers=hb).json()
    q1 = client.post("/qr/my", json={"amount": "75.00"}, headers=hb).json()
    q2 = client.post("/qr/my", json={"amount": "75.00"}, headers=hb).json()
    assert len({static["payload"], q1["payload"], q2["payload"]}) == 3
    assert 14 * 60 <= q1["expires_in"] <= 15 * 60


def test_scan_and_pay_personal_qr_any_amount(client):
    ha, hb, _ = setup(client)
    qr = client.post("/qr/my", json={}, headers=hb).json()
    info = client.post("/qr/resolve", json={"payload": qr["payload"]}, headers=ha).json()
    assert info == {"name": "Fatima Osman", "is_merchant": False, "amount": None, "expires_at": info["expires_at"]}

    r = client.post("/qr/pay", json={"payload": qr["payload"], "amount": "50", "pin": PIN}, headers=ha)
    assert r.status_code == 201 and r.json()["type"] == "qr_payment"
    assert balance_of(B) == Decimal("150.00")


def test_qr_with_amount_is_single_use(client):
    ha, hb, _ = setup(client)
    qr = client.post("/qr/my", json={"amount": "75.00"}, headers=hb).json()
    # amount comes from the QR
    r = client.post("/qr/pay", json={"payload": qr["payload"], "pin": PIN}, headers=ha)
    assert r.status_code == 201 and r.json()["amount"] == "75.00"
    # second time: expired
    r = client.post("/qr/pay", json={"payload": qr["payload"], "pin": PIN}, headers=ha)
    assert err(r)["code"] == "QR_EXPIRED"
    assert balance_of(A) == Decimal("925.00")


def test_qr_amount_cannot_be_changed(client):
    ha, hb, _ = setup(client)
    qr = client.post("/qr/my", json={"amount": "75.00"}, headers=hb).json()
    r = client.post("/qr/pay", json={"payload": qr["payload"], "amount": "1.00", "pin": PIN}, headers=ha)
    assert err(r)["code"] == "QR_AMOUNT_MISMATCH"


def test_expired_qr_rejected(client):
    ha, hb, _ = setup(client)
    qr = client.post("/qr/my", json={}, headers=hb).json()
    with SessionLocal() as s:
        s.execute(update(QRCode).values(expires_at=datetime.now(timezone.utc) - timedelta(seconds=1)))
        s.commit()
    r = client.post("/qr/resolve", json={"payload": qr["payload"]}, headers=ha)
    assert err(r)["code"] == "QR_EXPIRED"


def test_fake_and_own_qr(client):
    ha, hb, _ = setup(client)
    assert err(client.post("/qr/resolve", json={"payload": "hello"}, headers=ha))["code"] == "QR_INVALID"
    assert err(client.post("/qr/resolve", json={"payload": "SUDAPAY:1:fake"}, headers=ha))["code"] == "QR_INVALID"
    mine = client.post("/qr/my", json={}, headers=ha).json()
    assert err(client.post("/qr/resolve", json={"payload": mine["payload"]}, headers=ha))["code"] == "CANNOT_SEND_TO_SELF"


def test_pay_requires_amount_when_qr_has_none(client):
    ha, hb, _ = setup(client)
    qr = client.post("/qr/my", json={}, headers=hb).json()
    r = client.post("/qr/pay", json={"payload": qr["payload"], "pin": PIN}, headers=ha)
    assert err(r)["code"] == "AMOUNT_REQUIRED"


def test_merchant_qr_static_and_reusable(client):
    ha, hb, hm = setup(client)
    q1 = client.get("/qr/merchant", headers=hm).json()
    q2 = client.get("/qr/merchant", headers=hm).json()
    assert q1["payload"] == q2["payload"] and q1["is_merchant"] is True
    assert q1["expires_in"] > 365 * 24 * 3600

    info = client.post("/qr/resolve", json={"payload": q1["payload"]}, headers=ha).json()
    assert info["name"] == "Al-Amal Market" and info["is_merchant"] is True
    for _ in range(2):
        r = client.post("/qr/pay", json={"payload": q1["payload"], "amount": "20", "pin": PIN}, headers=ha)
        assert r.status_code == 201
    assert balance_of(M) == Decimal("40.00")


def test_only_merchants_have_shop_qr(client):
    ha, _, _ = setup(client)
    assert err(client.get("/qr/merchant", headers=ha))["code"] == "NOT_A_MERCHANT"


def test_qr_wrong_pin(client):
    ha, hb, _ = setup(client)
    qr = client.post("/qr/my", json={"amount": "10"}, headers=hb).json()
    r = client.post("/qr/pay", json={"payload": qr["payload"], "pin": "999990"}, headers=ha)
    assert err(r)["code"] == "PIN_INVALID"
    assert balance_of(A) == Decimal("1000.00")
