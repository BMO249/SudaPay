"""Security helpers, phone format, health check and error format."""
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.security import (
    create_token, decode_token, hash_secret, random_digits, verify_secret,
)
from app.utils.phone import local_format, normalize_phone

client = TestClient(app)


# ---------- hashing ----------
def test_hash_is_not_plain_and_verifies():
    h = hash_secret("123456")
    assert h != "123456" and h.startswith("$2")
    assert verify_secret("123456", h)
    assert not verify_secret("654321", h)


def test_verify_bad_hash_returns_false():
    assert verify_secret("123456", "not-a-hash") is False


def test_random_digits():
    code = random_digits(6)
    assert len(code) == 6 and code.isdigit()


# ---------- JWT ----------
def test_token_roundtrip_and_purpose():
    t = create_token("user-1", "access", 5)
    assert decode_token(t, "access") == "user-1"
    assert decode_token(t, "register") is None  # wrong purpose


def test_expired_token_is_rejected():
    t = create_token("user-1", "access", -1)
    assert decode_token(t, "access") is None


def test_tampered_token_is_rejected():
    t = create_token("user-1", "access", 5)
    assert decode_token(t[:-2] + "xx", "access") is None


# ---------- phone ----------
@pytest.mark.parametrize("raw", [
    "0912345678", "912345678", "249912345678", "+249912345678",
    "00249912345678", "+249 91 234 5678", "0112345678",
])
def test_valid_phones(raw):
    assert normalize_phone(raw) in ("+249912345678", "+249112345678")


@pytest.mark.parametrize("raw", ["", "12345", "0812345678", "+20912345678", "09123456789", "abc"])
def test_invalid_phones(raw):
    assert normalize_phone(raw) is None


def test_local_format():
    assert local_format("+249912345678") == "0912345678"


# ---------- API ----------
def test_health():
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok", "database": "connected"}


def test_root_redirects_to_docs():
    r = client.get("/", follow_redirects=False)
    assert r.status_code == 307
    assert r.headers["location"] == "/docs"


def test_validation_error_format():
    r = client.post("/api/v1/auth/otp/request", json={})
    assert r.status_code == 422
    body = r.json()["error"]
    assert body["code"] == "VALIDATION_ERROR"
    assert body["fields"][0]["field"] == "phone"


def test_unknown_route_error_format():
    r = client.get("/nope")
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "NOT_FOUND"
