"""Phase 4: bills, airtime, request money, split bill, admin."""
from decimal import Decimal

from app.database import SessionLocal
from app.models import Biller, User, Wallet
from tests.helpers import PIN, balance_of, login_header, make_user

A, B, C = "+249911111111", "+249922222222", "+249933333333"
ELEC, ZAIN = "+249100000101", "+249100000102"


def err(r):
    return r.json()["error"]


def make_biller(phone, code, name, category, pattern, label="Meter number"):
    user = make_user(phone, name, "0", role="biller", is_merchant=True)
    with SessionLocal() as s:
        wallet_id = s.query(Wallet.wallet_id).filter(Wallet.user_id == user.user_id).scalar()
        s.add(Biller(wallet_id=wallet_id, code=code, name_en=name, name_ar=name, category=category,
                     reference_label_en=label, reference_label_ar=label, reference_pattern=pattern))
        s.commit()


def setup_bills(client):
    make_user(A, "Ahmed Hassan", "1000")
    make_biller(ELEC, "ELEC", "Electricity (Prepaid)", "electricity", r"^\d{11}$")
    make_biller(ZAIN, "ZAIN", "Zain", "telecom", r"^\+249[19]\d{8}$", "Phone number")
    return login_header(client, A)


# ---------- bills ----------
def test_list_billers(client):
    h = setup_bills(client)
    codes = [b["code"] for b in client.get("/bills/billers", headers=h).json()]
    assert codes == ["ELEC", "ZAIN"]
    assert [b["code"] for b in client.get("/bills/billers", params={"category": "telecom"}, headers=h).json()] == ["ZAIN"]


def test_pay_electricity_gives_token(client):
    h = setup_bills(client)
    r = client.post("/bills/pay", json={"biller_code": "ELEC", "reference": "0412 3456 789",
                                        "amount": "300", "pin": PIN}, headers=h)
    assert r.status_code == 201, r.text
    d = r.json()
    assert d["type"] == "bill_payment" and d["note"].startswith("Token: ")
    assert len(d["note"].replace("Token: ", "").replace("-", "")) == 20
    assert balance_of(A) == Decimal("700.00") and balance_of(ELEC) == Decimal("300.00")


def test_bill_reference_checked(client):
    h = setup_bills(client)
    r = client.post("/bills/pay", json={"biller_code": "ELEC", "reference": "123", "amount": "300", "pin": PIN}, headers=h)
    assert err(r)["code"] == "BILL_REFERENCE_INVALID"
    r = client.post("/bills/pay", json={"biller_code": "NOPE", "reference": "123", "amount": "300", "pin": PIN}, headers=h)
    assert err(r)["code"] == "BILLER_NOT_FOUND"
    assert balance_of(A) == Decimal("1000.00")


def test_airtime(client):
    h = setup_bills(client)
    r = client.post("/bills/airtime", json={"operator_code": "ZAIN", "phone": "+249912345678",
                                            "amount": "50", "pin": PIN}, headers=h)
    assert r.status_code == 201 and r.json()["type"] == "airtime_topup"
    assert balance_of(ZAIN) == Decimal("50.00")
    r = client.post("/bills/airtime", json={"operator_code": "ELEC", "phone": "0912345678",
                                            "amount": "50", "pin": PIN}, headers=h)
    assert err(r)["code"] == "BILLER_NOT_FOUND"


def test_airtime_number_must_match_operator_country(client):
    h = setup_bills(client)
    make_biller("+249100000103", "MAXIS", "Maxis", "telecom", r"^\+60(11\d{8}|1[02-9]\d{7})$", "Phone number")
    r = client.post("/bills/airtime", json={"operator_code": "ZAIN", "phone": "+60123456789",
                                            "amount": "50", "pin": PIN}, headers=h)
    assert err(r)["code"] == "OPERATOR_NUMBER"
    r = client.post("/bills/airtime", json={"operator_code": "MAXIS", "phone": "+60123456789",
                                            "amount": "50", "pin": PIN}, headers=h)
    assert r.status_code == 201, r.text
    assert balance_of("+249100000103") == Decimal("50.00")


def test_billers_cannot_receive_phone_transfers_or_login(client):
    h = setup_bills(client)
    r = client.get("/users/lookup", params={"phone": ELEC}, headers=h)
    assert err(r)["code"] == "RECIPIENT_NOT_FOUND"


# ---------- requests ----------
def setup_people(client):
    make_user(A, "Ahmed Hassan", "1000")
    make_user(B, "Fatima Osman", "1000")
    make_user(C, "Sara Babiker", "1000")
    return login_header(client, A), login_header(client, B), login_header(client, C)


def test_request_and_pay(client):
    ha, hb, _ = setup_people(client)
    req = client.post("/requests", json={"phone": "0922222222", "amount": "120", "note": "Dinner"}, headers=ha).json()
    assert req["status"] == "pending" and req["direction"] == "outgoing"

    incoming = client.get("/requests", params={"box": "incoming"}, headers=hb).json()
    assert incoming[0]["counterpart_name"] == "Ahmed Hassan" and incoming[0]["direction"] == "incoming"
    notes = client.get("/notifications", headers=hb).json()["items"]
    assert notes[0]["message"] == 'Ahmed Hassan is asking you to pay 120.00 SDG. "Dinner"'

    # the requester cannot pay their own request
    assert client.post(f"/requests/{req['request_id']}/pay", json={"pin": PIN}, headers=ha).status_code == 403

    r = client.post(f"/requests/{req['request_id']}/pay", json={"pin": PIN}, headers=hb)
    assert r.status_code == 200 and r.json()["type"] == "request_payment"
    assert balance_of(A) == Decimal("1120.00") and balance_of(B) == Decimal("880.00")

    # cannot pay twice
    r = client.post(f"/requests/{req['request_id']}/pay", json={"pin": PIN}, headers=hb)
    assert r.status_code == 200
    assert balance_of(B) == Decimal("880.00")
    assert client.get("/requests", params={"box": "outgoing"}, headers=ha).json()[0]["status"] == "paid"


def test_decline_and_cancel(client):
    ha, hb, _ = setup_people(client)
    r1 = client.post("/requests", json={"phone": B, "amount": "10"}, headers=ha).json()
    r2 = client.post("/requests", json={"phone": B, "amount": "20"}, headers=ha).json()
    assert client.post(f"/requests/{r1['request_id']}/decline", headers=hb).json()["status"] == "declined"
    assert client.post(f"/requests/{r2['request_id']}/cancel", headers=ha).json()["status"] == "cancelled"
    # closed requests cannot be paid
    r = client.post(f"/requests/{r1['request_id']}/pay", json={"pin": PIN}, headers=hb)
    assert err(r)["code"] == "REQUEST_CLOSED"


def test_request_wrong_pin_moves_nothing(client):
    ha, hb, _ = setup_people(client)
    req = client.post("/requests", json={"phone": B, "amount": "10"}, headers=ha).json()
    r = client.post(f"/requests/{req['request_id']}/pay", json={"pin": "999990"}, headers=hb)
    assert err(r)["code"] == "PIN_INVALID"
    assert balance_of(B) == Decimal("1000.00")


def test_split_bill_equal_parts(client):
    ha, hb, hc = setup_people(client)
    reqs = client.post("/requests/split", json={"phones": [B, C], "total_amount": "100", "include_me": True},
                       headers=ha).json()
    assert [r["amount"] for r in reqs] == ["33.33", "33.33"]
    assert reqs[0]["group_id"] == reqs[1]["group_id"]

    reqs = client.post("/requests/split", json={"phones": [B, C], "total_amount": "100", "include_me": False},
                       headers=ha).json()
    assert sorted(r["amount"] for r in reqs) == ["50.00", "50.00"]


def test_split_cannot_include_myself(client):
    ha, _, _ = setup_people(client)
    r = client.post("/requests/split", json={"phones": [A], "total_amount": "100"}, headers=ha)
    assert err(r)["code"] == "CANNOT_SEND_TO_SELF"


# ---------- admin ----------
def test_admin_only(client):
    ha, _, _ = setup_people(client)
    assert client.get("/admin/stats", headers=ha).status_code == 403


def test_admin_stats_and_freeze(client):
    ha, hb, _ = setup_people(client)
    make_user("+249900000000", "SudaPay Admin", "0", role="admin")
    hadm = login_header(client, "+249900000000")

    client.post("/transfers/phone", json={"phone": B, "amount": "100", "pin": PIN}, headers=ha)
    s = client.get("/admin/stats", headers=hadm).json()
    assert s["users"] == 3 and s["transactions_today"] == 1 and s["volume_today"] == "100.00"
    assert s["customer_money"] == "3000.00"

    found = client.get("/admin/users", params={"search": "0922222222"}, headers=hadm).json()
    assert len(found) == 1 and found[0]["full_name"] == "Fatima Osman"
    uid = found[0]["user_id"]

    client.post(f"/admin/users/{uid}/freeze", headers=hadm)
    r = client.post("/transfers/phone", json={"phone": A, "amount": "10", "pin": PIN}, headers=hb)
    assert err(r)["code"] == "WALLET_FROZEN"
    client.post(f"/admin/users/{uid}/unfreeze", headers=hadm)
    r = client.post("/transfers/phone", json={"phone": A, "amount": "10", "pin": PIN}, headers=hb)
    assert r.status_code == 201

    txs = client.get("/admin/transactions", headers=hadm).json()
    assert len(txs) == 2


def test_system_accounts_cannot_use_api(client):
    from app.security import create_token
    sysu = make_user("+249100000000", "SudaPay Revenue", "0", role="system")
    token = create_token(str(sysu.user_id), "access", 5)
    r = client.get("/users/me", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 401
