"""The seed script works and is safe to run twice."""
from decimal import Decimal

from sqlalchemy import func, select

import seed
from app.database import SessionLocal
from app.models import Biller, Transaction, User, Wallet
from tests.helpers import balance_of


def counts():
    with SessionLocal() as s:
        return (
            s.scalar(select(func.count()).select_from(User)),
            s.scalar(select(func.count()).select_from(Transaction)),
            s.scalar(select(func.count()).select_from(Biller)),
            s.scalar(select(func.sum(Wallet.balance))),
        )


def test_seed_twice(client, capsys):
    seed.main()
    first = counts()
    seed.main()
    assert counts() == first  # nothing added the second time
    users, txs, billers, total = first
    assert users == 10 + 10 and txs == 12 and billers == 10

    # demo login works and history is visible
    r = client.post("/auth/login", json={"phone": "0911111111", "password": seed.PASSWORD})
    assert r.status_code == 200
    h = {"Authorization": f"Bearer {r.json()['access_token']}"}
    assert len(client.get("/transactions", headers=h).json()["items"]) == 11
    assert client.post("/auth/pin/verify", json={"pin": seed.PIN}, headers=h).status_code == 200

    # a seeded voucher can be redeemed
    before = balance_of("+249911111111")
    r = client.post("/reload/redeem", json={"serial": "4821-7730-1956-2048"}, headers=h)
    assert r.status_code == 201
    assert balance_of("+249911111111") == before + Decimal("5000")
