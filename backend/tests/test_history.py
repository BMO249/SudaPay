"""Phase 3: wallet, history, details, recent recipients, notifications."""
from tests.helpers import PIN, login_header, make_user

A, B, C = "+249911111111", "+249922222222", "+249933333333"


def send(client, h, phone, amount):
    r = client.post("/transfers/phone", json={"phone": phone, "amount": amount, "pin": PIN}, headers=h)
    assert r.status_code == 201, r.text
    return r.json()


def setup_three(client):
    make_user(A, "Ahmed Hassan", "1000")
    make_user(B, "Fatima Osman", "1000")
    make_user(C, "Sara Babiker", "1000")
    return login_header(client, A), login_header(client, B), login_header(client, C)


def test_wallet_and_overview(client):
    ha, hb, _ = setup_three(client)
    send(client, ha, B, "100")
    w = client.get("/wallet", headers=ha).json()
    assert w["balance"] == "900.00" and w["currency"] == "SDG"

    o = client.get("/wallet/overview", headers=hb).json()
    assert o["wallet"]["balance"] == "1100.00"
    assert o["unread_notifications"] == 1
    assert o["recent_transactions"][0]["direction"] == "in"
    assert o["recent_transactions"][0]["counterpart_name"] == "Ahmed Hassan"


def test_history_filters_and_paging(client):
    ha, hb, _ = setup_three(client)
    for amt in ("10", "20", "30"):
        send(client, ha, B, amt)
    send(client, hb, A, "5")
    send(client, ha, C, "1")

    page = client.get("/transactions", headers=ha).json()
    assert [i["amount"] for i in page["items"]] == ["1.00", "5.00", "30.00", "20.00", "10.00"]

    out = client.get("/transactions", params={"direction": "out"}, headers=ha).json()["items"]
    assert len(out) == 4 and all(i["direction"] == "out" for i in out)
    inn = client.get("/transactions", params={"direction": "in"}, headers=ha).json()["items"]
    assert len(inn) == 1 and inn[0]["counterpart_name"] == "Fatima Osman"

    p1 = client.get("/transactions", params={"limit": 2}, headers=ha).json()
    assert len(p1["items"]) == 2 and p1["next_before"]
    p2 = client.get("/transactions", params={"limit": 2, "before": p1["next_before"]}, headers=ha).json()
    assert [i["amount"] for i in p2["items"]] == ["30.00", "20.00"]

    assert client.get("/transactions", params={"type": "qr_payment"}, headers=ha).json()["items"] == []


def test_detail_only_for_owner(client):
    ha, hb, hc = setup_three(client)
    tx = send(client, ha, B, "100")
    tid = tx["transaction_id"]

    mine = client.get(f"/transactions/{tid}", headers=ha).json()
    assert mine["direction"] == "out" and mine["balance_after"] == "900.00"
    theirs = client.get(f"/transactions/{tid}", headers=hb).json()
    assert theirs["direction"] == "in" and theirs["balance_after"] == "1100.00"
    assert theirs["sender_phone"] == "0911111111"

    r = client.get(f"/transactions/{tid}", headers=hc)  # not part of it
    assert r.status_code == 404 and r.json()["error"]["code"] == "TRANSACTION_NOT_FOUND"


def test_recent_recipients(client):
    ha, _, _ = setup_three(client)
    send(client, ha, B, "1")
    send(client, ha, C, "1")
    send(client, ha, B, "1")
    names = [r["full_name"] for r in client.get("/transfers/recent-recipients", headers=ha).json()]
    assert names == ["Fatima Osman", "Sara Babiker"]


def test_notifications_read(client):
    ha, hb, hc = setup_three(client)
    send(client, ha, B, "1")
    send(client, ha, B, "2")

    page = client.get("/notifications", headers=hb).json()
    assert page["unread_count"] == 2 and len(page["items"]) == 2
    nid = page["items"][0]["notification_id"]

    # someone else cannot mark my notification
    assert client.post(f"/notifications/{nid}/read", headers=hc).status_code == 404

    assert client.post(f"/notifications/{nid}/read", headers=hb).json()["is_read"] is True
    assert client.get("/notifications/unread-count", headers=hb).json() == {"unread_count": 1}
    assert client.post("/notifications/read-all", headers=hb).json() == {"unread_count": 0}
    assert client.get("/notifications/unread-count", headers=hb).json() == {"unread_count": 0}
