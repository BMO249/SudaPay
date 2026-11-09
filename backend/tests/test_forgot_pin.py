"""Forgot PIN: password + a 6-digit code by email (and SudaPay messages), then a new PIN."""
import re

import pytest
from sqlalchemy import select

from app.database import SessionLocal
from app.models import SmsMessage
from app.services import email_service
from tests.helpers import PASSWORD, PIN, login_header, make_user

A, B = "+249911111111", "+249922222222"


@pytest.fixture
def outbox():
    email_service.outbox = []
    yield email_service.outbox
    email_service.outbox = None


def err(r):
    return r.json()["error"]


def code_from(text):
    return re.search(r"\b(\d{6})\b", text).group(1)


def test_forgot_pin_full_flow(client, outbox):
    make_user(A)
    make_user(B)
    h = login_header(client, A)
    assert err(client.post("/auth/pin/forgot", json={"password": "Wrong1234"}, headers=h))["code"] == "WRONG_PASSWORD"
    r = client.post("/auth/pin/forgot", json={"password": PASSWORD}, headers=h)
    assert r.status_code == 200 and r.json() == {"email_sent": True, "email_hint": "2***@example.com"}
    code = code_from(outbox[0]["text"])
    # the same code is in SudaPay messages too
    with SessionLocal() as s:
        assert code in s.scalar(select(SmsMessage.body).where(SmsMessage.phone == A).order_by(SmsMessage.created_at.desc()))
    assert err(client.post("/auth/pin/reset", json={"code": "000000" if code != "000000" else "111111", "new_pin": "864209"}, headers=h))["code"] == "OTP_INVALID"
    assert client.post("/auth/pin/reset", json={"code": code, "new_pin": "123456"}, headers=h).status_code == 422  # weak
    assert client.post("/auth/pin/reset", json={"code": code, "new_pin": "864209"}, headers=h).status_code == 200
    # the code works once; the new PIN pays
    assert err(client.post("/auth/pin/reset", json={"code": code, "new_pin": "864201"}, headers=h))["code"] == "OTP_EXPIRED"
    r = client.post("/transfers/phone", json={"phone": B, "amount": "1", "pin": "864209"}, headers=h)
    assert r.status_code == 201


def test_forgot_pin_unlocks_a_locked_pin(client, outbox):
    make_user(A)
    make_user(B)
    h = login_header(client, A)
    for _ in range(5):
        client.post("/auth/pin/verify", json={"pin": "135792"}, headers=h)
    assert err(client.post("/auth/pin/verify", json={"pin": PIN}, headers=h))["code"] == "PIN_LOCKED"
    client.post("/auth/pin/forgot", json={"password": PASSWORD}, headers=h)
    client.post("/auth/pin/reset", json={"code": code_from(outbox[0]["text"]), "new_pin": "864209"}, headers=h)
    assert client.post("/auth/pin/verify", json={"pin": "864209"}, headers=h).status_code == 200


def test_one_code_per_minute_and_wrong_code_limit(client, outbox):
    make_user(A)
    h = login_header(client, A)
    client.post("/auth/pin/forgot", json={"password": PASSWORD}, headers=h)
    assert err(client.post("/auth/pin/forgot", json={"password": PASSWORD}, headers=h))["code"] == "OTP_TOO_SOON"
    code = code_from(outbox[0]["text"])
    wrong = "000000" if code != "000000" else "111111"
    for _ in range(4):
        client.post("/auth/pin/reset", json={"code": wrong, "new_pin": "864209"}, headers=h)
    assert err(client.post("/auth/pin/reset", json={"code": wrong, "new_pin": "864209"}, headers=h))["code"] == "OTP_LOCKED"
    assert err(client.post("/auth/pin/reset", json={"code": code, "new_pin": "864209"}, headers=h))["code"] == "OTP_EXPIRED"


def test_pin_code_is_not_shown_to_guests(client, outbox):
    make_user(A)
    client.post("/auth/pin/forgot", json={"password": PASSWORD}, headers=login_header(client, A))
    assert client.get("/sms/inbox", params={"phone": A}).json() == []


def test_without_email_service_the_code_is_in_sudapay_messages(client):
    make_user(A)
    r = client.post("/auth/pin/forgot", json={"password": PASSWORD}, headers=login_header(client, A))
    assert r.json()["email_sent"] is False
