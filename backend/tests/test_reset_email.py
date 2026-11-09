"""Forgot password by email: one-time link (15 minutes) + PIN."""
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import update

from app.database import SessionLocal
from app.models import OtpCode
from app.services import email_service
from tests.helpers import PASSWORD, PIN, make_user

A = "+249911111111"
EMAIL = "249911111111@example.com"  # make_user: phone without + then @example.com


@pytest.fixture
def outbox():
    email_service.outbox = []
    yield email_service.outbox
    email_service.outbox = None


def err(r):
    return r.json()["error"]


def link_token(mail):
    return mail["text"].split("/reset?t=")[1].split()[0]


def test_reset_by_email(client, outbox):
    make_user(A, "Ahmed Hassan")
    assert client.post("/auth/password/forgot-email", json={"email": EMAIL.upper()}).status_code == 200
    assert len(outbox) == 1 and outbox[0]["to"] == EMAIL and "15" in outbox[0]["text"]
    token = link_token(outbox[0])
    r = client.post("/auth/password/email-verify", json={"token": token})
    assert r.status_code == 200, r.text
    reset = r.json()["reset_token"]
    # the link works only once
    assert err(client.post("/auth/password/email-verify", json={"token": token}))["code"] == "LINK_INVALID"
    # the PIN is still needed
    r = client.post("/auth/password/reset", json={"reset_token": reset, "pin": "135792", "new_password": "NewPass2026"})
    assert err(r)["code"] == "PIN_INVALID"
    r = client.post("/auth/password/reset", json={"reset_token": reset, "pin": PIN, "new_password": "NewPass2026"})
    assert r.status_code == 200
    assert client.post("/auth/login", json={"phone": A, "password": "NewPass2026"}).status_code == 200


def test_unknown_email_gets_the_same_answer(client, outbox):
    r = client.post("/auth/password/forgot-email", json={"email": "nobody@example.com"})
    assert r.status_code == 200 and r.json() == {"ok": True} and outbox == []


def test_one_email_per_minute(client, outbox):
    make_user(A)
    client.post("/auth/password/forgot-email", json={"email": EMAIL})
    client.post("/auth/password/forgot-email", json={"email": EMAIL})
    assert len(outbox) == 1


def test_link_expires(client, outbox):
    make_user(A)
    client.post("/auth/password/forgot-email", json={"email": EMAIL})
    with SessionLocal() as s:
        s.execute(update(OtpCode).values(expires_at=datetime.now(timezone.utc) - timedelta(seconds=1)))
        s.commit()
    assert err(client.post("/auth/password/email-verify", json={"token": link_token(outbox[0])}))["code"] == "LINK_INVALID"


def test_fake_link_and_link_not_stored(client, outbox):
    make_user(A)
    client.post("/auth/password/forgot-email", json={"email": EMAIL})
    token = link_token(outbox[0])
    with SessionLocal() as s:
        stored = s.query(OtpCode.code_hash).scalar()
    assert token not in stored and stored.startswith("link:")
    assert err(client.post("/auth/password/email-verify", json={"token": "x" * 43}))["code"] == "LINK_INVALID"
    assert client.post("/auth/login", json={"phone": A, "password": PASSWORD}).status_code == 200


def test_without_brevo_key_nothing_is_sent(client):
    make_user(A)
    assert email_service.outbox is None
    assert client.post("/auth/password/forgot-email", json={"email": EMAIL}).status_code == 200
