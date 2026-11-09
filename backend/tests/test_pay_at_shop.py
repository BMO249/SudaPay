"""Pay at shop: the customer shows a one-time code, the shop scans it and takes the amount."""
import threading
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import update

from app.database import SessionLocal
from app.errors import AppError
from app.models import QRCode, User
from app.services import qr_service
from tests.helpers import PIN, balance_of, login_header, make_user

C, SHOP, OTHER = "+249911111111", "+249955555555", "+249922222222"


def err(r):
    return r.json()["error"]


def setup(client):
    make_user(C, "Ahmed Hassan", "1000")
    make_user(SHOP, "Al-Amal Market", "0", is_merchant=True)
    make_user(OTHER, "Fatima Osman", "0")
    return login_header(client, C), login_header(client, SHOP), login_header(client, OTHER)


def test_pay_at_shop(client):
    hc, hs, _ = setup(client)
    assert err(client.post("/qr/paycode", json={"pin": "135792"}, headers=hc))["code"] == "PIN_INVALID"
    code = client.post("/qr/paycode", json={"pin": PIN}, headers=hc).json()
    assert code["payload"].startswith("SUDAPAY:PAY:") and code["expires_in"] == 120
    r = client.post("/qr/collect", json={"payload": code["payload"], "amount": "250", "client_ref": "shop-ref-0001"}, headers=hs)
    assert r.status_code == 201, r.text
    assert r.json()["type"] == "qr_payment" and r.json()["sender_name"] == "Ahmed Hassan"
    assert balance_of(C) == Decimal("750.00") and balance_of(SHOP) == Decimal("250.00")
    # the shop retries the same request: no second charge
    again = client.post("/qr/collect", json={"payload": code["payload"], "amount": "250", "client_ref": "shop-ref-0001"}, headers=hs)
    assert again.json()["transaction_id"] == r.json()["transaction_id"]
    # a new request with the same code: used
    r = client.post("/qr/collect", json={"payload": code["payload"], "amount": "10", "client_ref": "shop-ref-0002"}, headers=hs)
    assert err(r)["code"] == "QR_EXPIRED"
    assert balance_of(C) == Decimal("750.00")


def test_only_shops_collect_and_codes_cannot_be_scanned_to_pay(client):
    hc, hs, ho = setup(client)
    code = client.post("/qr/paycode", json={"pin": PIN}, headers=hc).json()["payload"]
    assert err(client.post("/qr/collect", json={"payload": code, "amount": "10"}, headers=ho))["code"] == "NOT_A_MERCHANT"
    assert err(client.post("/qr/resolve", json={"payload": code}, headers=ho))["code"] == "PAY_CODE_FOR_SHOP"


def test_new_code_cancels_the_old_one_and_codes_expire(client):
    hc, hs, _ = setup(client)
    old = client.post("/qr/paycode", json={"pin": PIN}, headers=hc).json()["payload"]
    new = client.post("/qr/paycode", json={"pin": PIN}, headers=hc).json()["payload"]
    assert err(client.post("/qr/collect", json={"payload": old, "amount": "10"}, headers=hs))["code"] == "QR_EXPIRED"
    with SessionLocal() as s:
        s.execute(update(QRCode).where(QRCode.qr_code == new).values(expires_at=datetime.now(timezone.utc) - timedelta(seconds=1)))
        s.commit()
    assert err(client.post("/qr/collect", json={"payload": new, "amount": "10"}, headers=hs))["code"] == "QR_EXPIRED"


def test_not_enough_money(client):
    hc, hs, _ = setup(client)
    code = client.post("/qr/paycode", json={"pin": PIN}, headers=hc).json()["payload"]
    assert err(client.post("/qr/collect", json={"payload": code, "amount": "5000"}, headers=hs))["code"] == "INSUFFICIENT_BALANCE"


def test_code_pays_once_under_race(client):
    hc, hs, _ = setup(client)
    code = client.post("/qr/paycode", json={"pin": PIN}, headers=hc).json()["payload"]
    with SessionLocal() as s:
        shop = s.query(User).filter(User.phone_number == SHOP).one()
        shop_id = shop.user_id
    ok, errors = [], []

    def run(i):
        with SessionLocal() as s:
            shop = s.get(User, shop_id)
            try:
                ok.append(qr_service.collect(s, shop, payload=code, amount=Decimal("100"), client_ref=f"race-ref-{i:04d}").transaction_id)
            except AppError as e:
                errors.append(e.code)

    threads = [threading.Thread(target=run, args=(i,)) for i in range(5)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert len(ok) == 1 and set(errors) == {"QR_EXPIRED"}
    assert balance_of(C) == Decimal("900.00")
