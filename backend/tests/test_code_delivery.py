"""Code delivery: the code is in SudaPay messages at once, the email goes in the background
with 3 tries, 30 s between codes, 5 codes per number in 15 minutes, phone numbers in E.164."""
import urllib.error
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import update

from app import rate_limit
from app.config import settings
from app.models import OtpCode
from app.services import email_service
from app.utils.phone import normalize_phone
from tests.helpers import last_otp

PHONE = "+249912345678"


def err(r):
    return r.json()["error"]


def reg_token(client, phone="0912345678"):
    client.post("/auth/otp/request", json={"phone": phone, "language": "en"})
    r = client.post("/auth/otp/verify", json={"phone": phone, "code": last_otp(normalize_phone(phone))})
    return r.json()["registration_token"]


def email_request(client, token, email="new@example.com"):
    return client.post("/auth/email/request", json={"registration_token": token, "email": email, "language": "en"})


def age_codes(db, seconds):
    db.execute(update(OtpCode).values(created_at=OtpCode.created_at - timedelta(seconds=seconds)))
    db.commit()


# ---------- the code is never only in the email ----------
def test_email_code_is_in_sudapay_messages_at_once(client):
    token = reg_token(client)
    r = email_request(client, token)
    assert r.status_code == 200
    assert r.json()["email_sent"] is False  # no email service in tests: the app shows the messages link
    inbox = client.get("/sms/inbox", params={"phone": "0912345678"}).json()
    mail = [m for m in inbox if m["body"].startswith("[email] ")]
    assert len(mail) == 1 and "confirm this email" in mail[0]["body"]


def test_forgot_password_email_code_is_shown_to_guests_with_the_other_codes(client):
    from tests.helpers import make_user
    make_user(PHONE)
    assert client.post("/auth/password/forgot-email", json={"email": "249912345678@example.com"}).status_code == 200
    inbox = client.get("/sms/inbox", params={"phone": "0912345678"}).json()
    assert [m for m in inbox if m["body"].startswith("[email] ")]


# ---------- background sending with retry ----------
def test_email_is_sent_after_the_answer_with_three_tries(client, monkeypatch, caplog):
    monkeypatch.setattr(settings, "BREVO_API_KEY", "test-key")
    monkeypatch.setattr(settings, "EMAIL_FROM", "sender@example.com")
    monkeypatch.setattr(email_service.time, "sleep", lambda s: None)
    tries = []

    def fake_urlopen(req, timeout):
        tries.append(1)
        if len(tries) < 3:
            raise urllib.error.URLError("network down")

        class Res:
            status = 201
            def __enter__(self): return self
            def __exit__(self, *a): return False
        return Res()

    monkeypatch.setattr(email_service.urllib.request, "urlopen", fake_urlopen)
    caplog.set_level("INFO", logger="sudapay.email")
    r = email_request(client, reg_token(client))
    assert r.status_code == 200 and r.json()["email_sent"] is True
    assert len(tries) == 3  # failed, failed, sent
    log = caplog.text
    assert "try 1/3" in log and "try 3/3" in log and "sent" in log
    assert "new@example.com" not in log  # never the address in the logs


def test_a_refused_email_is_not_retried(monkeypatch):
    monkeypatch.setattr(settings, "BREVO_API_KEY", "test-key")
    monkeypatch.setattr(settings, "EMAIL_FROM", "sender@example.com")
    tries = []

    def refuse(req, timeout):
        tries.append(1)
        raise urllib.error.HTTPError(req.full_url, 401, "Unauthorized", {}, None)

    monkeypatch.setattr(email_service.urllib.request, "urlopen", refuse)
    assert email_service.send_email_with_retry("a@example.com", "s", "t", "<p>t</p>") is False
    assert len(tries) == 1  # a wrong key will not work on the 2nd try either


# ---------- resend and limits ----------
def test_resend_after_30_seconds_and_the_new_code_replaces_the_old(client, db):
    token = reg_token(client)
    assert email_request(client, token).status_code == 200
    r = email_request(client, token)
    assert r.status_code == 429 and err(r)["code"] == "OTP_TOO_SOON" and err(r)["retry_after"] <= 31
    age_codes(db, 31)
    assert email_request(client, token).status_code == 200
    # only the newest email code works
    open_codes = db.query(OtpCode).filter(OtpCode.code_hash.startswith("regmail:"), OtpCode.used.is_(False)).count()
    assert open_codes == 1


def test_sms_resend_waits_30_seconds(client, db):
    client.post("/auth/otp/request", json={"phone": "0912345678"})
    r = client.post("/auth/otp/request", json={"phone": "0912345678"})
    assert err(r)["code"] == "OTP_TOO_SOON" and err(r)["retry_after"] <= 31
    age_codes(db, 31)
    assert client.post("/auth/otp/request", json={"phone": "0912345678"}).status_code == 200


def test_five_codes_per_number_in_15_minutes(client, db):
    for i in range(5):
        db.add(OtpCode(phone=PHONE, code_hash="x", used=True, expires_at=datetime.now(timezone.utc),
                       created_at=datetime.now(timezone.utc) - timedelta(minutes=1 + i)))
    db.commit()
    r = client.post("/auth/otp/request", json={"phone": "0912345678"})
    assert r.status_code == 429 and err(r)["code"] == "OTP_LIMIT" and err(r)["retry_after"] > 0
    # codes older than 15 minutes do not count
    db.execute(update(OtpCode).values(created_at=OtpCode.created_at - timedelta(minutes=15)))
    db.commit()
    assert client.post("/auth/otp/request", json={"phone": "0912345678"}).status_code == 200


def test_per_ip_limit_is_20_codes_in_15_minutes(client):
    assert (rate_limit.OTP.max_hits, rate_limit.OTP.seconds) == (20, 900)


# ---------- phone numbers ----------
@pytest.mark.parametrize("typed,stored", [
    ("0912345678", "+249912345678"),
    ("+249 91 234 5678", "+249912345678"),
    ("+2490912345678", "+249912345678"),     # a 0 after the country code
    ("00249912345678", "+249912345678"),
    ("249-91-234-5678", "+249912345678"),
    ("٠٩١٢٣٤٥٦٧٨", "+249912345678"),  # Arabic digits
    ("+60 12-345 6789", "+60123456789"),
    ("+600123456789", "+60123456789"),
    ("601123456789", "+601123456789"),
    ("0060 11 2345 6789", "+601123456789"),
])
def test_numbers_are_stored_in_e164(typed, stored):
    assert normalize_phone(typed) == stored


def test_login_and_registration_use_the_same_number_form(client):
    from tests.helpers import PASSWORD, make_user
    make_user("+60123456789")
    for typed in ("+60123456789", "+60 12 345 6789", "+600123456789", "60123456789"):
        r = client.post("/auth/login", json={"phone": typed, "password": PASSWORD})
        assert r.status_code == 200, (typed, r.text)


def test_server_start_rewrites_old_numbers_to_e164(db):
    import importlib

    from sqlalchemy import select

    from app.models import User
    from tests.helpers import make_user
    make_user("0912345678")          # an old row saved without the country code
    make_user("+601123456789")
    make_user("601123456789")        # same person as above in another form: only reported
    importlib.import_module("scripts.setup_db").normalize_phones()
    phones = set(db.scalars(select(User.phone_number)))
    assert "+249912345678" in phones and "0912345678" not in phones
    assert "601123456789" in phones  # left for a manual check, never merged
