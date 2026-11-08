"""Security checks: tokens, rate limits, headers, private data."""
import time

import jwt
import pytest

from app import rate_limit
from app.config import settings
from app.security import create_token, decode_token
from tests.helpers import PASSWORD, PIN, auth_header, login_header, make_user

A, B = "+249911111111", "+249922222222"


def err(r):
    return r.json()["error"]


@pytest.fixture
def limits_on(monkeypatch):
    monkeypatch.setattr(settings, "RATE_LIMIT_ENABLED", True)
    for w in rate_limit.ALL:
        w.reset()
    yield
    for w in rate_limit.ALL:
        w.reset()


# ---------- tokens ----------
def test_token_with_wrong_purpose_is_refused():
    token = create_token("abc", "register", 5)
    assert decode_token(token, "access") is None
    assert decode_token(token, "register") == "abc"


def test_token_signed_with_other_key_is_refused():
    fake = jwt.encode({"sub": "abc", "purpose": "access", "exp": int(time.time()) + 60},
                      "x" * 40, algorithm="HS256")
    assert decode_token(fake, "access") is None


def test_unsigned_token_is_refused():
    fake = jwt.encode({"sub": "abc", "purpose": "access", "exp": int(time.time()) + 60},
                      None, algorithm="none")
    assert decode_token(fake, "access") is None


def test_expired_token_is_refused():
    assert decode_token(create_token("abc", "access", -1), "access") is None


def test_token_without_expiry_is_refused():
    fake = jwt.encode({"sub": "abc", "purpose": "access"}, settings.SECRET_KEY, algorithm="HS256")
    assert decode_token(fake, "access") is None


def test_endpoints_need_login(client):
    for path in ("/users/me", "/wallet", "/transactions", "/notifications", "/admin/stats"):
        r = client.get(path)
        assert r.status_code == 401, path
    r = client.get("/users/me", headers=auth_header("not-a-token"))
    assert r.status_code == 401


def test_customer_cannot_open_admin_or_agent(client):
    make_user(A)
    h = login_header(client, A)
    assert client.get("/admin/stats", headers=h).status_code == 403
    assert client.get("/agent/summary", headers=h).status_code == 403


# ---------- private data ----------
def test_profile_has_no_secrets(client):
    make_user(A)
    body = client.get("/users/me", headers=login_header(client, A)).text
    for word in ("password", "pin_hash", "hash", "failed_"):
        assert word not in body


def test_receipt_of_other_user_is_hidden(client):
    make_user(A)
    make_user(B)
    ha, hb = login_header(client, A), login_header(client, B)
    r = client.post("/transfers/phone", json={"phone": "0922222222", "amount": "50", "pin": PIN}, headers=ha)
    assert r.status_code == 201, r.text
    tx_id = r.json()["transaction_id"]
    make_user("+249933333333")
    hc = login_header(client, "+249933333333")
    assert client.get(f"/transactions/{tx_id}", headers=hc).status_code == 404
    assert client.get(f"/transactions/{tx_id}", headers=hb).status_code == 200


def test_security_headers(client):
    r = client.get("/shortcode".join(["/sms", ""]))
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"
    assert r.headers["cache-control"] == "no-store"


# ---------- rate limits ----------
def test_login_limit_per_ip(client, limits_on):
    for _ in range(rate_limit.LOGIN.max_hits):
        client.post("/auth/login", json={"phone": "0911111111", "password": "Wrong1234"})
    r = client.post("/auth/login", json={"phone": "0911111111", "password": PASSWORD})
    assert r.status_code == 429
    assert err(r)["code"] == "RATE_LIMITED"
    assert err(r)["retry_after"] > 0


def test_otp_limit_per_ip(client, limits_on):
    for i in range(rate_limit.OTP.max_hits):
        client.post("/auth/otp/request", json={"phone": f"09123400{i:02d}", "language": "en"})
    r = client.post("/auth/otp/request", json={"phone": "0912340099", "language": "en"})
    assert r.status_code == 429


def test_lookup_limit_per_user(client, limits_on):
    make_user(A)
    make_user(B)
    h = login_header(client, A)
    for _ in range(rate_limit.LOOKUP.max_hits):
        assert client.get("/users/lookup", params={"phone": "0922222222"}, headers=h).status_code == 200
    assert client.get("/users/lookup", params={"phone": "0922222222"}, headers=h).status_code == 429


def test_wrong_voucher_codes_are_limited(client, limits_on):
    make_user(A)
    make_user("+249977777777", "Agent", "50000", role="agent")
    h, hg = login_header(client, A), login_header(client, "+249977777777")
    for i in range(rate_limit.VOUCHER_WRONG.max_hits):
        r = client.post("/reload/redeem", json={"serial": f"1234-5678-9012-{i:04d}"}, headers=h)
        assert err(r)["code"] == "VOUCHER_INVALID"
    # now even a real code waits, so guessing stops
    v = client.post("/agent/vouchers", json={"amount": "500", "pin": PIN}, headers=hg).json()
    r = client.post("/reload/redeem", json={"serial": v["serial_code"]}, headers=h)
    assert r.status_code == 429


def test_limits_off_does_nothing(client):
    for _ in range(rate_limit.LOGIN.max_hits + 5):
        r = client.post("/auth/login", json={"phone": "0911111111", "password": "Wrong1234"})
        assert r.status_code != 429


def test_weak_secret_key_stops_the_server(monkeypatch):
    import importlib

    import app.config as config
    monkeypatch.setenv("SECRET_KEY", "short")
    with pytest.raises(RuntimeError, match="too weak"):
        importlib.reload(config)
    monkeypatch.undo()
    importlib.reload(config)
