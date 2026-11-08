"""Small helpers shared by tests."""
import re
from datetime import date

from sqlalchemy import select

from app.database import SessionLocal
from app.models import SmsMessage

PASSWORD = "Secret123"
PIN = "482915"


def last_otp(phone: str) -> str:
    """Read the code from the newest SMS sent to this phone (like the SMS Simulator)."""
    with SessionLocal() as s:
        body = s.scalar(
            select(SmsMessage.body)
            .where(SmsMessage.phone == phone, SmsMessage.direction == "out")
            .order_by(SmsMessage.created_at.desc())
            .limit(1)
        )
    return re.search(r"\b(\d{6})\b", body).group(1)


def registration_body(token: str, **overrides) -> dict:
    body = {
        "registration_token": token,
        "full_name": "Ahmed Hassan",
        "email": "ahmed@example.com",
        "date_of_birth": "1998-04-12",
        "password": PASSWORD,
        "nationality": "Sudanese",
        "id_type": "national_id",
        "pin": PIN,
        "language": "en",
    }
    body.update(overrides)
    return body


def register(client, phone="0912345678", email="ahmed@example.com", **overrides) -> dict:
    """Full API registration flow. Returns the /auth/register JSON (token + user)."""
    r = client.post("/auth/otp/request", json={"phone": phone, "language": "en"})
    assert r.status_code == 200, r.text
    full = "+249" + phone[1:] if phone.startswith("0") else phone
    r = client.post("/auth/otp/verify", json={"phone": phone, "code": last_otp(full)})
    assert r.status_code == 200, r.text
    token = r.json()["registration_token"]
    r = client.post("/auth/register", json=registration_body(token, email=email, **overrides))
    assert r.status_code == 201, r.text
    return r.json()


def make_user(
    phone: str, name: str = "Test User", balance: str = "10000.00", *, role: str = "customer",
    is_merchant: bool = False, language: str = "en", pin: str = PIN, active: bool = True,
):
    """Create a user + wallet directly in the DB (fast, no OTP). Returns the user."""
    from decimal import Decimal

    from app.models import User, Wallet
    from app.security import hash_secret

    with SessionLocal() as s:
        user = User(
            phone_number=phone, full_name=name, email=f"{phone[1:]}@example.com",
            date_of_birth=date(1995, 1, 1), nationality="Sudanese", id_type="national_id",
            password_hash=hash_secret(PASSWORD), pin_hash=hash_secret(pin), language=language,
            is_verified=True, is_merchant=is_merchant, role=role,
        )
        s.add(user)
        s.flush()
        s.add(Wallet(user_id=user.user_id, balance=Decimal(balance), is_active=active))
        s.commit()
        s.refresh(user)
        s.expunge(user)
        return user


def login_header(client, phone: str) -> dict:
    r = client.post("/auth/login", json={"phone": phone, "password": PASSWORD})
    assert r.status_code == 200, r.text
    return auth_header(r.json()["access_token"])


def balance_of(phone: str):
    from app.models import User, Wallet

    with SessionLocal() as s:
        return s.scalar(select(Wallet.balance).join(User).where(User.phone_number == phone))


def auth_header(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def years_ago(n: int) -> str:
    today = date.today()
    return today.replace(year=today.year - n).isoformat()
