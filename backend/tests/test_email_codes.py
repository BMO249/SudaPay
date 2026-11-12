"""Codes by email: confirm the email at registration, and forgot password (code + PIN)."""
import re
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select, update

from app.config import settings
from app.database import SessionLocal
from app.models import OtpCode
from app.services import email_service
from tests.helpers import PIN, last_otp, make_user, registration_body

A = "+249911111111"
EMAIL_A = "249911111111@example.com"  # make_user: phone without + then @example.com


@pytest.fixture
def outbox():
    email_service.outbox = []
    yield email_service.outbox
    email_service.outbox = None


def err(r):
    return r.json()["error"]


def code_in(mail):
    return re.search(r"\b(\d{6})\b", mail["text"]).group(1)


def reg_token(client, phone="0912345678"):
    client.post("/auth/otp/request", json={"phone": phone, "language": "en"})
    r = client.post("/auth/otp/verify", json={"phone": phone, "code": last_otp("+249" + phone[1:])})
    return r.json()["registration_token"]


# ---------- registration ----------
def test_register_needs_the_email_code(client, outbox, monkeypatch):
    monkeypatch.setattr(settings, "EMAIL_CODE_REQUIRED", True)
    token = reg_token(client)
    body = registration_body(token, email="new@example.com")
    assert err(client.post("/auth/register", json=body))["code"] == "EMAIL_NOT_VERIFIED"

    r = client.post("/auth/email/request", json={"registration_token": token, "email": "new@example.com", "language": "en"})
    assert r.status_code == 200 and r.json()["email_sent"] is True
    assert outbox[0]["to"] == "new@example.com" and "confirm this email" in outbox[0]["text"]
    code = code_in(outbox[0])
    wrong = "000000" if code != "000000" else "111111"
    r = client.post("/auth/email/verify", json={"registration_token": token, "email": "new@example.com", "code": wrong})
    assert err(r)["code"] == "OTP_INVALID" and err(r)["attempts_left"] == 4
    # a code for one email does not confirm another email
    r = client.post("/auth/email/verify", json={"registration_token": token, "email": "other@example.com", "code": code})
    assert err(r)["code"] == "OTP_EXPIRED"
    r = client.post("/auth/email/verify", json={"registration_token": token, "email": "new@example.com", "code": code})
    assert r.status_code == 200
    email_token = r.json()["email_token"]
    # the email token is for this email only
    assert err(client.post("/auth/register", json={**body, "email": "x@example.com", "email_token": email_token}))["code"] == "EMAIL_NOT_VERIFIED"
    r = client.post("/auth/register", json={**body, "email_token": email_token})
    assert r.status_code == 201, r.text


def test_email_code_rules(client, outbox, monkeypatch):
    make_user(A)
    token = reg_token(client)
    # an email that already has an account
    r = client.post("/auth/email/request", json={"registration_token": token, "email": EMAIL_A, "language": "en"})
    assert err(r)["code"] == "EMAIL_TAKEN"
    # one code per minute
    client.post("/auth/email/request", json={"registration_token": token, "email": "n@example.com", "language": "en"})
    r = client.post("/auth/email/request", json={"registration_token": token, "email": "n@example.com", "language": "en"})
    assert err(r)["code"] == "OTP_TOO_SOON"
    # expired
    with SessionLocal() as s:
        s.execute(update(OtpCode).values(expires_at=datetime.now(timezone.utc) - timedelta(seconds=1)))
        s.commit()
    r = client.post("/auth/email/verify", json={"registration_token": token, "email": "n@example.com", "code": code_in(outbox[0])})
    assert err(r)["code"] == "OTP_EXPIRED"
    # a bad registration token
    assert err(client.post("/auth/email/request", json={"registration_token": "x", "email": "n@example.com"}))["code"] == "REGISTRATION_EXPIRED"


def test_code_is_stored_as_hash(client, outbox):
    token = reg_token(client)
    client.post("/auth/email/request", json={"registration_token": token, "email": "n@example.com", "language": "ar"})
    code = code_in(outbox[0])
    with SessionLocal() as s:
        stored = s.scalar(select(OtpCode.code_hash).where(OtpCode.code_hash.startswith("regmail:")))
    assert code not in stored and stored.startswith("regmail:")
    assert "رمز تأكيد بريدك" in outbox[0]["text"]


# ---------- forgot password by email ----------
def test_forgot_password_by_email_code(client, outbox):
    make_user(A)
    assert client.post("/auth/password/forgot-email", json={"email": EMAIL_A.upper()}).json() == {"ok": True}
    assert len(outbox) == 1 and "reset your password" in outbox[0]["text"]
    code = code_in(outbox[0])
    r = client.post("/auth/password/email-verify", json={"email": EMAIL_A, "code": code})
    assert r.status_code == 200, r.text
    reset = r.json()["reset_token"]
    assert err(client.post("/auth/password/email-verify", json={"email": EMAIL_A, "code": code}))["code"] == "OTP_EXPIRED"
    r = client.post("/auth/password/reset", json={"reset_token": reset, "pin": "135792", "new_password": "NewPass2026"})
    assert err(r)["code"] == "PIN_INVALID"  # the PIN is still needed
    assert client.post("/auth/password/reset", json={"reset_token": reset, "pin": PIN, "new_password": "NewPass2026"}).status_code == 200
    assert client.post("/auth/login", json={"phone": A, "password": "NewPass2026"}).status_code == 200


def test_unknown_email_same_answer_and_one_code_per_minute(client, outbox):
    assert client.post("/auth/password/forgot-email", json={"email": "nobody@example.com"}).json() == {"ok": True}
    assert outbox == []
    make_user(A)
    client.post("/auth/password/forgot-email", json={"email": EMAIL_A})
    assert client.post("/auth/password/forgot-email", json={"email": EMAIL_A}).json() == {"ok": True}
    assert len(outbox) == 1


def test_sms_codes_and_email_codes_do_not_mix(client, outbox):
    make_user(A)
    client.post("/auth/password/forgot-email", json={"email": EMAIL_A})
    email_code = code_in(outbox[0])
    # an SMS reset code request does not cancel the email code, and the SMS check ignores it
    client.post("/auth/password/forgot", json={"phone": A})
    r = client.post("/auth/password/verify", json={"phone": A, "code": last_otp(A)})
    assert r.status_code == 200
    assert client.post("/auth/password/email-verify", json={"email": EMAIL_A, "code": email_code}).status_code == 200
