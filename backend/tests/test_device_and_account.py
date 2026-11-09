"""Open with the PIN on a remembered phone, delete my account, maintenance mode."""
from decimal import Decimal

from sqlalchemy import select

from app.config import settings
from app.database import SessionLocal
from app.models import User, Wallet
from tests.helpers import PASSWORD, PIN, login_header, make_user

A, B = "+249911111111", "+249922222222"


def err(r):
    return r.json()["error"]


def device_token(client, phone=A):
    return client.post("/auth/device", headers=login_header(client, phone)).json()["device_token"]


# ---------- PIN login ----------
def test_open_with_pin(client):
    make_user(A)
    token = device_token(client)
    r = client.post("/auth/pin-login", json={"device_token": token, "pin": PIN})
    assert r.status_code == 200 and r.json()["user"]["phone_local"] == "0911111111"
    r = client.post("/auth/pin-login", json={"device_token": token, "pin": "135792"})
    assert err(r)["code"] == "PIN_INVALID" and err(r)["attempts_left"] == 4


def test_pin_login_locks_after_five_wrong_pins(client):
    make_user(A)
    token = device_token(client)
    for _ in range(5):
        client.post("/auth/pin-login", json={"device_token": token, "pin": "135792"})
    assert err(client.post("/auth/pin-login", json={"device_token": token, "pin": PIN}))["code"] == "PIN_LOCKED"


def test_device_stops_working_after_password_change(client):
    make_user(A)
    token = device_token(client)
    client.post("/auth/password/change", json={"current_password": PASSWORD, "new_password": "NewPass2026"},
                headers=login_header(client, A))
    assert err(client.post("/auth/pin-login", json={"device_token": token, "pin": PIN}))["code"] == "DEVICE_EXPIRED"


def test_access_token_is_not_a_device_token(client):
    make_user(A)
    access = client.post("/auth/login", json={"phone": A, "password": PASSWORD}).json()["access_token"]
    assert err(client.post("/auth/pin-login", json={"device_token": access, "pin": PIN}))["code"] == "DEVICE_EXPIRED"


# ---------- delete account ----------
def test_delete_account(client):
    make_user(A, balance="0")
    token = device_token(client)
    h = login_header(client, A)
    assert err(client.post("/auth/account/delete", json={"password": "Wrong1234", "pin": PIN}, headers=h))["code"] == "WRONG_PASSWORD"
    r = client.post("/auth/account/delete", json={"password": PASSWORD, "pin": PIN}, headers=h)
    assert r.status_code == 200, r.text
    with SessionLocal() as s:
        u = s.scalar(select(User).join(Wallet).where(User.full_name == "Deleted user"))
        assert u.phone_number.startswith("D") and u.email.endswith("@deleted.sudapay") and not u.wallet.is_active
    # the number is free again, the old login and the remembered phone do not work
    assert client.post("/auth/login", json={"phone": A, "password": PASSWORD}).status_code == 401
    assert err(client.post("/auth/pin-login", json={"device_token": token, "pin": PIN}))["code"] == "DEVICE_EXPIRED"
    assert client.post("/auth/otp/request", json={"phone": A, "language": "en"}).status_code == 200


def test_cannot_delete_with_money_left(client):
    make_user(A, balance="10")
    r = client.post("/auth/account/delete", json={"password": PASSWORD, "pin": PIN}, headers=login_header(client, A))
    assert err(r)["code"] == "BALANCE_NOT_ZERO"


def test_old_transfers_stay_after_delete(client):
    make_user(A, balance="100")
    make_user(B)
    h = login_header(client, A)
    client.post("/transfers/phone", json={"phone": B, "amount": "100", "pin": PIN}, headers=h)
    assert client.post("/auth/account/delete", json={"password": PASSWORD, "pin": PIN}, headers=h).status_code == 200
    items = client.get("/transactions", headers=login_header(client, B)).json()["items"]
    assert len(items) == 1 and items[0]["counterpart_name"] == "Deleted user" and Decimal(items[0]["amount"]) == 100


# ---------- maintenance ----------
def test_maintenance_mode(client, monkeypatch):
    make_user(A)
    make_user("+249900000000", "Owner", role="admin")
    h, ho = login_header(client, A), login_header(client, "+249900000000")
    monkeypatch.setattr(settings, "MAINTENANCE_MODE", True)
    r = client.get("/wallet", headers=h)
    assert r.status_code == 503 and err(r)["code"] == "MAINTENANCE"
    assert client.get("/app/info").json()["maintenance"] is True
    assert client.get("/wallet", headers=ho).status_code == 200      # the owner still works
    assert client.post("/auth/login", json={"phone": A, "password": PASSWORD}).status_code == 200
    monkeypatch.setattr(settings, "MAINTENANCE_MODE", False)
    assert client.get("/wallet", headers=h).status_code == 200


def test_app_info_support_email(client, monkeypatch):
    assert client.get("/app/info").json()["support_email"] is None
    monkeypatch.setattr(settings, "SUPPORT_EMAIL", "help@example.com")
    assert client.get("/app/info").json()["support_email"] == "help@example.com"
