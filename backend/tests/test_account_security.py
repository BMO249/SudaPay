"""Forgot password, change password, change PIN, private SMS inbox."""
from sqlalchemy import select

from app.database import SessionLocal
from app.models import Notification, SmsMessage
from tests.helpers import PASSWORD, PIN, auth_header, last_otp, login_header, make_user

A, B = "+249911111111", "+249922222222"
NEW_PASSWORD = "NewPass2026"


def err(r):
    return r.json()["error"]


def login(client, phone, password):
    return client.post("/auth/login", json={"phone": phone, "password": password})


# ---------- forgot password ----------
def reset_token(client, phone=A):
    assert client.post("/auth/password/forgot", json={"phone": phone}).status_code == 200
    r = client.post("/auth/password/verify", json={"phone": phone, "code": last_otp(phone)})
    assert r.status_code == 200, r.text
    return r.json()["reset_token"]


def test_forgot_password_full_flow(client):
    make_user(A)
    token = reset_token(client)
    r = client.post("/auth/password/reset", json={"reset_token": token, "pin": PIN, "new_password": NEW_PASSWORD})
    assert r.status_code == 200, r.text
    assert login(client, A, PASSWORD).status_code == 401
    assert login(client, A, NEW_PASSWORD).status_code == 200
    with SessionLocal() as s:  # the owner is told by SMS and in the app
        assert s.scalar(select(SmsMessage).where(SmsMessage.body.contains("password was changed")))
        assert s.scalar(select(Notification).where(Notification.message.contains("password was changed")))


def test_forgot_password_needs_the_pin(client):
    make_user(A)
    token = reset_token(client)
    r = client.post("/auth/password/reset", json={"reset_token": token, "pin": "135792", "new_password": NEW_PASSWORD})
    assert err(r)["code"] == "PIN_INVALID"
    assert login(client, A, PASSWORD).status_code == 200  # nothing changed


def test_forgot_password_unknown_number_and_bad_token(client):
    assert err(client.post("/auth/password/forgot", json={"phone": "0999999999"}))["code"] == "RECIPIENT_NOT_FOUND"
    r = client.post("/auth/password/reset", json={"reset_token": "x", "pin": PIN, "new_password": NEW_PASSWORD})
    assert err(r)["code"] == "REG_TOKEN_INVALID"


def test_registration_token_cannot_reset_a_password(client):
    make_user(A)
    client.post("/auth/otp/request", json={"phone": "0933333333", "language": "en"})
    r = client.post("/auth/otp/verify", json={"phone": "0933333333", "code": last_otp("+249933333333")})
    token = r.json()["registration_token"]
    r = client.post("/auth/password/reset", json={"reset_token": token, "pin": PIN, "new_password": NEW_PASSWORD})
    assert err(r)["code"] == "REG_TOKEN_INVALID"


def test_reset_password_unlocks_login(client):
    make_user(A)
    for _ in range(5):
        login(client, A, "Wrong1234")
    assert err(login(client, A, PASSWORD))["code"] == "ACCOUNT_LOCKED"
    token = reset_token(client)
    client.post("/auth/password/reset", json={"reset_token": token, "pin": PIN, "new_password": NEW_PASSWORD})
    assert login(client, A, NEW_PASSWORD).status_code == 200


# ---------- change password / PIN ----------
def test_change_password(client):
    make_user(A)
    h = login_header(client, A)
    r = client.post("/auth/password/change", json={"current_password": "Wrong1234", "new_password": NEW_PASSWORD}, headers=h)
    assert err(r)["code"] == "WRONG_PASSWORD" and err(r)["attempts_left"] == 4
    r = client.post("/auth/password/change", json={"current_password": PASSWORD, "new_password": "short"}, headers=h)
    assert r.status_code == 422
    r = client.post("/auth/password/change", json={"current_password": PASSWORD, "new_password": NEW_PASSWORD}, headers=h)
    assert r.status_code == 200
    assert login(client, A, NEW_PASSWORD).status_code == 200


def test_change_pin(client):
    make_user(A)
    make_user(B)
    h = login_header(client, A)
    assert err(client.post("/auth/pin/change", json={"current_pin": "135792", "new_pin": "864209"}, headers=h))["code"] == "PIN_INVALID"
    assert client.post("/auth/pin/change", json={"current_pin": PIN, "new_pin": "123456"}, headers=h).status_code == 422
    assert err(client.post("/auth/pin/change", json={"current_pin": PIN, "new_pin": PIN}, headers=h))["code"] == "PIN_SAME"
    assert client.post("/auth/pin/change", json={"current_pin": PIN, "new_pin": "864209"}, headers=h).status_code == 200
    # the new PIN pays, the old one does not
    r = client.post("/transfers/phone", json={"phone": B, "amount": "10", "pin": PIN}, headers=h)
    assert err(r)["code"] == "PIN_INVALID"
    r = client.post("/transfers/phone", json={"phone": B, "amount": "10", "pin": "864209"}, headers=h)
    assert r.status_code == 201


# ---------- private SMS inbox ----------
def test_inbox_is_private(client):
    make_user(A)
    make_user(B)
    client.post("/sms/inbound", json={"from_phone": A, "body": f"BAL {PIN}"})  # balance reply for A
    # someone else, logged in: refused
    r = client.get("/sms/inbox", params={"phone": A}, headers=login_header(client, B))
    assert err(r)["code"] == "FORBIDDEN"
    # not logged in: no balance messages of a registered number
    assert client.get("/sms/inbox", params={"phone": A}).json() == []
    # ... only a fresh verification code (to reset a password)
    client.post("/auth/password/forgot", json={"phone": A})
    box = client.get("/sms/inbox", params={"phone": A}).json()
    assert len(box) == 1 and "verification code" in box[0]["body"]
    # the owner sees everything
    assert len(client.get("/sms/inbox", params={"phone": A}, headers=login_header(client, A)).json()) == 3


def test_inbox_of_a_new_number_shows_the_registration_code(client):
    client.post("/auth/otp/request", json={"phone": "0933333333", "language": "ar"})
    box = client.get("/sms/inbox", params={"phone": "0933333333"}).json()
    assert len(box) == 1 and "رمز التحقق" in box[0]["body"]


def test_bad_token_on_inbox_is_treated_as_logged_out(client):
    make_user(A)
    assert client.get("/sms/inbox", params={"phone": A}, headers=auth_header("bad")).json() == []
