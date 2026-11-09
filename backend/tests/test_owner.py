"""The owner account: real wallet + dashboard, roles, start without demo data."""
from decimal import Decimal

from sqlalchemy import func, select

import seed
from app.database import SessionLocal
from app.models import Biller, User
from scripts import make_owner
from tests.helpers import PIN, balance_of, login_header, make_user

OWNER, A, B = "+60123456789", "+249911111111", "+249922222222"


def err(r):
    return r.json()["error"]


def test_make_owner_script(capsys):
    make_user(OWNER, "Mohamed Owner")
    assert make_owner.main(["0123"]) == 1                 # not a number
    assert make_owner.main(["+60198765432"]) == 1         # nobody has it
    assert make_owner.main(["+60 12-345 6789"]) == 0
    with SessionLocal() as s:
        assert s.scalar(select(User.role).where(User.phone_number == OWNER)) == "admin"


def test_owner_has_a_normal_wallet(client):
    make_user(OWNER, "Mohamed Owner", "1000", role="admin")
    make_user(A, "Ahmed Hassan", "1000")
    ho, ha = login_header(client, OWNER), login_header(client, A)
    # the owner can send and receive like everyone
    r = client.post("/transfers/phone", json={"phone": A, "amount": "100", "pin": PIN}, headers=ho)
    assert r.status_code == 201, r.text
    r = client.post("/transfers/phone", json={"phone": OWNER, "amount": "40", "pin": PIN}, headers=ha)
    assert r.status_code == 201, r.text
    assert balance_of(OWNER) == Decimal("940.00")
    assert client.get("/admin/stats", headers=ho).status_code == 200


def test_owner_sets_roles(client):
    make_user(OWNER, "Mohamed Owner", role="admin")
    a = make_user(A, "Ahmed Hassan")
    make_user(B, "Fatima Osman")
    ho, hb = login_header(client, OWNER), login_header(client, B)

    r = client.post(f"/admin/users/{a.user_id}/role", json={"role": "agent"}, headers=ho)
    assert r.json() == {"user_id": str(a.user_id), "role": "agent", "is_merchant": False}
    # the new agent can issue a voucher now
    ha = login_header(client, A)
    assert client.post("/agent/vouchers", json={"amount": "500", "pin": PIN}, headers=ha).status_code == 201

    r = client.post(f"/admin/users/{a.user_id}/role", json={"role": "customer", "is_merchant": True}, headers=ho)
    assert r.json()["role"] == "customer" and r.json()["is_merchant"] is True
    # only the owner may do this, and not on their own account
    assert client.post(f"/admin/users/{a.user_id}/role", json={"role": "agent"}, headers=hb).status_code == 403
    owner_id = client.get("/users/me", headers=ho).json()["user_id"]
    assert err(client.post(f"/admin/users/{owner_id}/role", json={"role": "customer"}, headers=ho))["code"] == "FORBIDDEN"


def test_seed_without_demo_people():
    seed.main(demo=False)
    seed.main(demo=False)  # safe to run twice
    with SessionLocal() as s:
        roles = dict(s.execute(select(User.role, func.count()).group_by(User.role)).all())
        assert roles == {"system": 1, "biller": 10}
        assert s.scalar(select(func.count()).select_from(Biller)) == 10


def test_owner_phone_setting_makes_the_owner(client, monkeypatch):
    from app.config import settings
    from tests.helpers import register

    monkeypatch.setattr(settings, "OWNER_PHONE", "+60123456789")
    me = register(client, phone="+60123456789", email="owner@example.com")
    assert me["user"]["role"] == "admin"
    other = register(client, phone="0922222222", email="other@example.com")
    assert other["user"]["role"] == "customer"


def test_owner_phone_promotes_at_server_start(monkeypatch):
    import importlib

    from app.config import settings

    make_user(OWNER, "Mohamed Owner")
    monkeypatch.setattr(settings, "OWNER_PHONE", OWNER)
    importlib.import_module("scripts.setup_db").promote_owner()
    with SessionLocal() as s:
        assert s.scalar(select(User.role).where(User.phone_number == OWNER)) == "admin"
