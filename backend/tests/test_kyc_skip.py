"""'Skip for now' on the ID photo and selfie steps (ALLOW_KYC_SKIP)."""
from sqlalchemy import select

from app.config import settings
from app.database import SessionLocal
from app.models import User, Wallet
from tests.helpers import last_otp, registration_body


def _token(client, phone="0912345678"):
    assert client.post("/auth/otp/request", json={"phone": phone, "language": "en"}).status_code == 200
    r = client.post("/auth/otp/verify", json={"phone": phone, "code": last_otp("+249" + phone[1:])})
    return r.json()["registration_token"]


def test_app_info_tells_the_app_if_skip_is_allowed(client, monkeypatch):
    monkeypatch.setattr(settings, "ALLOW_KYC_SKIP", False)
    assert client.get("/app/info").json()["allow_kyc_skip"] is False
    monkeypatch.setattr(settings, "ALLOW_KYC_SKIP", True)
    assert client.get("/app/info").json()["allow_kyc_skip"] is True


def test_skipped_user_is_saved_as_skipped_and_gets_the_welcome_balance(client, monkeypatch):
    monkeypatch.setattr(settings, "ALLOW_KYC_SKIP", True)
    r = client.post("/auth/register", json=registration_body(_token(client), kyc_skipped=True))
    assert r.status_code == 201, r.text
    with SessionLocal() as s:
        user = s.scalar(select(User).where(User.phone_number == "+249912345678"))
        assert user.kyc_status == "skipped"
        assert user.is_verified is False
        wallet = s.scalar(select(Wallet).where(Wallet.user_id == user.user_id))
        assert wallet.balance == settings.WELCOME_BALANCE
    # the account works like any other
    h = {"Authorization": f"Bearer {r.json()['access_token']}"}
    me = client.get("/users/me", headers=h).json()
    assert me["kyc_status"] == "skipped"
    assert client.get("/wallet", headers=h).status_code == 200


def test_skip_is_refused_when_the_flag_is_off(client, monkeypatch):
    monkeypatch.setattr(settings, "ALLOW_KYC_SKIP", False)
    r = client.post("/auth/register", json=registration_body(_token(client), kyc_skipped=True))
    assert r.status_code == 400
    assert r.json()["error"]["code"] == "KYC_REQUIRED"


def test_normal_registration_is_verified(client):
    r = client.post("/auth/register", json=registration_body(_token(client)))
    assert r.status_code == 201
    with SessionLocal() as s:
        user = s.scalar(select(User).where(User.phone_number == "+249912345678"))
        assert user.kyc_status == "verified" and user.is_verified is True
