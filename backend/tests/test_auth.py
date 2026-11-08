"""Phase 2: OTP, registration, login, PIN, profile."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select, update

from app.models import Notification, OtpCode, SmsMessage, User, Wallet
from tests.helpers import PASSWORD, PIN, auth_header, last_otp, register, registration_body, years_ago

PHONE = "+249912345678"


def err(r):
    return r.json()["error"]


# ---------- OTP ----------
def test_otp_is_stored_hashed_and_sent_to_simulator(client, db):
    r = client.post("/auth/otp/request", json={"phone": "0912345678"})
    assert r.status_code == 200
    assert r.json()["expires_in"] == 300

    otp = db.scalar(select(OtpCode).where(OtpCode.phone == PHONE))
    code = last_otp(PHONE)
    assert otp.code_hash != code and otp.code_hash.startswith("$2")
    assert code not in otp.code_hash


def test_otp_sms_language(client, db):
    client.post("/auth/otp/request", json={"phone": "0912345678", "language": "ar"})
    body = db.scalar(select(SmsMessage.body).where(SmsMessage.phone == PHONE))
    assert "رمز التحقق" in body


def test_otp_resend_too_soon(client):
    client.post("/auth/otp/request", json={"phone": "0912345678"})
    r = client.post("/auth/otp/request", json={"phone": "0912345678"})
    assert r.status_code == 429
    assert err(r)["code"] == "OTP_TOO_SOON"
    assert 0 < err(r)["retry_after"] <= 61


def test_otp_hour_limit(client, db):
    # 5 old requests inside the last hour, all older than 60 s
    for i in range(5):
        db.add(OtpCode(
            phone=PHONE, code_hash="x", used=True,
            expires_at=datetime.now(timezone.utc),
            created_at=datetime.now(timezone.utc) - timedelta(minutes=10 + i),
        ))
    db.commit()
    r = client.post("/auth/otp/request", json={"phone": "0912345678"})
    assert r.status_code == 429 and err(r)["code"] == "OTP_LIMIT"


def test_new_otp_cancels_old_one(client, db):
    client.post("/auth/otp/request", json={"phone": "0912345678"})
    old_code = last_otp(PHONE)
    db.execute(update(OtpCode).values(created_at=OtpCode.created_at - timedelta(minutes=2)))
    db.commit()
    client.post("/auth/otp/request", json={"phone": "0912345678"})
    new_code = last_otp(PHONE)
    if old_code != new_code:
        r = client.post("/auth/otp/verify", json={"phone": PHONE, "code": old_code})
        assert err(r)["code"] == "OTP_INVALID"
    r = client.post("/auth/otp/verify", json={"phone": PHONE, "code": new_code})
    assert r.status_code == 200


def test_otp_wrong_code_then_burned_after_5(client):
    client.post("/auth/otp/request", json={"phone": "0912345678"})
    good = last_otp(PHONE)
    wrong = "000000" if good != "000000" else "111111"
    for left in (4, 3, 2, 1):
        r = client.post("/auth/otp/verify", json={"phone": PHONE, "code": wrong})
        assert err(r)["code"] == "OTP_INVALID" and err(r)["attempts_left"] == left
    r = client.post("/auth/otp/verify", json={"phone": PHONE, "code": wrong})
    assert r.status_code == 429 and err(r)["code"] == "OTP_LOCKED"
    # even the right code does not work now
    r = client.post("/auth/otp/verify", json={"phone": PHONE, "code": good})
    assert err(r)["code"] == "OTP_NOT_FOUND"


def test_otp_expired(client, db):
    client.post("/auth/otp/request", json={"phone": "0912345678"})
    db.execute(update(OtpCode).values(expires_at=datetime.now(timezone.utc) - timedelta(seconds=1)))
    db.commit()
    r = client.post("/auth/otp/verify", json={"phone": PHONE, "code": last_otp(PHONE)})
    assert err(r)["code"] == "OTP_EXPIRED"


def test_otp_single_use(client):
    client.post("/auth/otp/request", json={"phone": "0912345678"})
    code = last_otp(PHONE)
    assert client.post("/auth/otp/verify", json={"phone": PHONE, "code": code}).status_code == 200
    r = client.post("/auth/otp/verify", json={"phone": PHONE, "code": code})
    assert err(r)["code"] == "OTP_NOT_FOUND"


def test_otp_bad_phone(client):
    r = client.post("/auth/otp/request", json={"phone": "12345"})
    assert r.status_code == 422 and err(r)["fields"][0]["field"] == "phone"


# ---------- register ----------
def test_register_creates_user_wallet_and_welcome(client, db):
    data = register(client)
    assert data["token_type"] == "bearer" and data["access_token"]
    assert data["user"]["phone_number"] == PHONE
    assert data["user"]["phone_local"] == "0912345678"
    assert data["user"]["is_verified"] is True
    assert "password_hash" not in data["user"] and "pin_hash" not in data["user"]

    user = db.scalar(select(User).where(User.phone_number == PHONE))
    assert user.password_hash != PASSWORD and user.pin_hash != PIN
    wallet = db.scalar(select(Wallet).where(Wallet.user_id == user.user_id))
    assert wallet.balance == Decimal("10000.00")
    assert db.scalar(select(Notification).where(Notification.user_id == user.user_id))


def test_register_phone_taken(client):
    register(client)
    r = client.post("/auth/otp/request", json={"phone": "0912345678"})
    assert r.status_code == 409 and err(r)["code"] == "PHONE_TAKEN"


def test_register_email_taken(client):
    register(client)
    client.post("/auth/otp/request", json={"phone": "0911111111"})
    r = client.post("/auth/otp/verify", json={"phone": "0911111111", "code": last_otp("+249911111111")})
    token = r.json()["registration_token"]
    r = client.post("/auth/register", json=registration_body(token, email="AHMED@example.com"))
    assert r.status_code == 409 and err(r)["code"] == "EMAIL_TAKEN"


def test_register_needs_valid_token(client):
    r = client.post("/auth/register", json=registration_body("not-a-token"))
    assert r.status_code == 401 and err(r)["code"] == "REGISTRATION_EXPIRED"


def test_register_rejects_access_token_as_registration_token(client):
    data = register(client)
    r = client.post("/auth/register", json=registration_body(data["access_token"], email="x@example.com"))
    assert err(r)["code"] == "REGISTRATION_EXPIRED"


def test_register_validation(client):
    cases = [
        ({"date_of_birth": years_ago(17)}, "date_of_birth"),
        ({"pin": "123456"}, "pin"),
        ({"pin": "111111"}, "pin"),
        ({"pin": "12345"}, "pin"),
        ({"password": "short1"}, "password"),
        ({"password": "onlyletters"}, "password"),
        ({"password": "a1" * 40}, "password"),
        ({"full_name": "Ahmed"}, "full_name"),
        ({"full_name": "Ahmed 123"}, "full_name"),
        ({"email": "not-an-email"}, "email"),
        ({"id_type": "driving_license"}, "id_type"),
    ]
    for override, field in cases:
        r = client.post("/auth/register", json=registration_body("x", **override))
        assert r.status_code == 422, override
        assert field in [f["field"] for f in err(r)["fields"]], override


def test_register_arabic_name(client):
    data = register(client, full_name="أحمد حسن", language="ar")
    assert data["user"]["full_name"] == "أحمد حسن"
    assert data["user"]["language"] == "ar"


# ---------- login ----------
def test_login_ok(client):
    register(client)
    r = client.post("/auth/login", json={"phone": "0912345678", "password": PASSWORD})
    assert r.status_code == 200 and r.json()["expires_in"] == 900


def test_login_unknown_phone(client):
    r = client.post("/auth/login", json={"phone": "0912345678", "password": PASSWORD})
    assert r.status_code == 401 and err(r)["code"] == "INVALID_CREDENTIALS"


def test_login_locks_after_5_wrong(client, db):
    register(client)
    for left in (4, 3, 2, 1):
        r = client.post("/auth/login", json={"phone": "0912345678", "password": "Wrong1234"})
        assert err(r)["code"] == "INVALID_CREDENTIALS" and err(r)["attempts_left"] == left
    r = client.post("/auth/login", json={"phone": "0912345678", "password": "Wrong1234"})
    assert r.status_code == 429 and err(r)["code"] == "ACCOUNT_LOCKED"
    assert err(r)["retry_after"] > 800

    # right password is also blocked while locked
    r = client.post("/auth/login", json={"phone": "0912345678", "password": PASSWORD})
    assert err(r)["code"] == "ACCOUNT_LOCKED"

    # after the lock ends, login works and the counter is clean
    db.execute(update(User).values(login_locked_until=datetime.now(timezone.utc) - timedelta(seconds=1)))
    db.commit()
    r = client.post("/auth/login", json={"phone": "0912345678", "password": PASSWORD})
    assert r.status_code == 200


def test_success_resets_wrong_counter(client, db):
    register(client)
    for _ in range(3):
        client.post("/auth/login", json={"phone": "0912345678", "password": "Wrong1234"})
    client.post("/auth/login", json={"phone": "0912345678", "password": PASSWORD})
    db.expire_all()
    assert db.scalar(select(User.failed_login_attempts)) == 0


# ---------- token / me ----------
def test_me_requires_token(client):
    r = client.get("/users/me")
    assert r.status_code == 401 and err(r)["code"] == "UNAUTHORIZED"
    r = client.get("/users/me", headers=auth_header("garbage"))
    assert r.status_code == 401 and err(r)["code"] == "SESSION_EXPIRED"


def test_me_and_language(client):
    token = register(client)["access_token"]
    r = client.get("/users/me", headers=auth_header(token))
    assert r.status_code == 200 and r.json()["full_name"] == "Ahmed Hassan"

    r = client.patch("/users/me/language", json={"language": "ar"}, headers=auth_header(token))
    assert r.json()["language"] == "ar"
    r = client.patch("/users/me/language", json={"language": "fr"}, headers=auth_header(token))
    assert r.status_code == 422


def test_registration_token_cannot_access_api(client):
    client.post("/auth/otp/request", json={"phone": "0912345678"})
    reg = client.post("/auth/otp/verify", json={"phone": PHONE, "code": last_otp(PHONE)}).json()
    r = client.get("/users/me", headers=auth_header(reg["registration_token"]))
    assert r.status_code == 401


def test_refresh(client):
    token = register(client)["access_token"]
    r = client.post("/auth/refresh", headers=auth_header(token))
    assert r.status_code == 200 and r.json()["access_token"]


# ---------- PIN ----------
def test_pin_verify_and_lock(client, db):
    token = register(client)["access_token"]
    h = auth_header(token)
    assert client.post("/auth/pin/verify", json={"pin": PIN}, headers=h).json() == {"valid": True}

    for left in (4, 3, 2, 1):
        r = client.post("/auth/pin/verify", json={"pin": "999990"}, headers=h)
        assert r.status_code == 400 and err(r)["code"] == "PIN_INVALID" and err(r)["attempts_left"] == left
    r = client.post("/auth/pin/verify", json={"pin": "999990"}, headers=h)
    assert r.status_code == 429 and err(r)["code"] == "PIN_LOCKED"
    r = client.post("/auth/pin/verify", json={"pin": PIN}, headers=h)
    assert err(r)["code"] == "PIN_LOCKED"

    # PIN lock does not block login
    r = client.post("/auth/login", json={"phone": "0912345678", "password": PASSWORD})
    assert r.status_code == 200
