"""Transfer screen: search, phone contacts (privacy first), favourites, recent."""
from sqlalchemy import select

import pytest

from app import rate_limit
from app.config import settings
from app.database import SessionLocal
from app.models import SavedContact
from tests.helpers import PASSWORD, PIN, login_header, make_user

ME = "+249911111111"
SARA = "+249922222222"
OMAR = "+60123456789"
STRANGER = "+249933333333"


@pytest.fixture
def limits_on(monkeypatch):
    monkeypatch.setattr(settings, "RATE_LIMIT_ENABLED", True)
    for w in rate_limit.ALL:
        w.reset()
    yield
    for w in rate_limit.ALL:
        w.reset()


def err(r):
    return r.json()["error"]


def setup():
    me = make_user(ME, "Mohamed Ali")
    sara = make_user(SARA, "Sara Ahmed Hassan")
    omar = make_user(OMAR, "Omar Yusuf")
    stranger = make_user(STRANGER, "Khalid Stranger")
    return me, sara, omar, stranger


def test_everything_needs_login(client):
    assert client.get("/contacts").status_code == 401
    assert client.get("/contacts/search", params={"q": "sa"}).status_code == 401
    assert client.post("/contacts/match", json={"contacts": []}).status_code == 401


def test_match_returns_and_saves_only_sudapay_users(client):
    setup()
    h = login_header(client, ME)
    r = client.post("/contacts/match", json={"contacts": [
        {"name": "Soso  my sister", "phones": ["092 222 2222"]},       # local form, Sudan
        {"name": "Omar KL", "phones": ["+60 12-345 6789", "0123"]},     # bad second number is ignored
        {"name": "Not on SudaPay", "phones": ["0944444444"]},          # not a user: never saved
        {"name": "Me", "phones": [ME]},                                # myself: ignored
    ]}, headers=h)
    assert r.status_code == 200, r.text
    got = {c["name"]: c for c in r.json()}
    assert set(got) == {"Soso my sister", "Omar KL"}
    assert got["Soso my sister"]["phone_masked"] == "092••••222"
    assert got["Omar KL"]["phone_masked"] == "+6012••••789"
    with SessionLocal() as s:
        rows = s.scalars(select(SavedContact.display_name)).all()
    assert sorted(rows) == ["Omar KL", "Soso my sister"]  # the other number is nowhere


def test_the_other_person_does_not_need_me_saved(client):
    setup()
    client.post("/contacts/match", json={"contacts": [{"name": "Soso", "phones": [SARA]}]},
                headers=login_header(client, ME))
    # Sara's own lists stay empty
    sara = client.get("/contacts", headers=login_header(client, SARA)).json()
    assert sara == {"favourites": [], "contacts": [], "recent": []}


def test_search_by_name_finds_only_my_own_people(client):
    setup()
    h = login_header(client, ME)
    client.post("/contacts/match", json={"contacts": [{"name": "Soso", "phones": [SARA]}]}, headers=h)
    names = lambda q: [c["name"] for c in client.get("/contacts/search", params={"q": q}, headers=h).json()]  # noqa: E731
    assert names("sos") == ["Soso"]
    assert names("hassan") == ["Soso"]     # her SudaPay name works too
    assert names("Khalid") == []           # a user I do not know is never found by name
    assert names("Omar") == []


def test_search_by_number(client):
    setup()
    h = login_header(client, ME)
    found = lambda q: client.get("/contacts/search", params={"q": q}, headers=h).json()  # noqa: E731
    # part of a number: nobody yet (I know nobody), and no listing of users
    assert found("0933") == []
    assert found("9") == []
    # the full number: like the check before paying
    r = found("0933333333")
    assert len(r) == 1 and r[0]["name"] == "Khalid Stranger" and r[0]["is_contact"] is False
    assert found("+60 12 345 6789")[0]["phone_local"] == OMAR
    assert found(ME) == []  # not myself
    # after I add Sara, part of her number finds her
    client.post("/contacts/match", json={"contacts": [{"name": "Soso", "phones": [SARA]}]}, headers=h)
    assert [c["name"] for c in found("2222")] == ["Soso"]


def test_empty_query_is_refused_and_results_are_at_most_10(client):
    me = make_user(ME, "Mohamed Ali")
    for i in range(12):
        make_user(f"+2499100000{i:02d}", f"Friend Number{i}")
    h = login_header(client, ME)
    assert client.get("/contacts/search", params={"q": ""}, headers=h).status_code == 422
    assert client.get("/contacts/search", params={"q": "   "}, headers=h).status_code == 400
    client.post("/contacts/match", json={"contacts": [
        {"name": f"Friend {i}", "phones": [f"+2499100000{i:02d}"]} for i in range(12)]}, headers=h)
    assert len(client.get("/contacts/search", params={"q": "friend"}, headers=h).json()) == 10
    assert me


def test_favourites_recent_and_remove(client):
    _, sara, omar, _ = setup()
    h = login_header(client, ME)
    # send to Omar: he is in recent
    r = client.post("/transfers/phone", json={"phone": OMAR, "amount": "100", "pin": PIN}, headers=h)
    assert r.status_code == 201, r.text
    assert [c["name"] for c in client.get("/contacts", headers=h).json()["recent"]] == ["Omar Yusuf"]
    # star Sara (not a contact, not recent)
    assert client.put(f"/contacts/{sara.user_id}/favourite", headers=h).status_code == 200
    assert client.put(f"/contacts/{sara.user_id}/favourite", headers=h).status_code == 200  # twice is fine
    over = client.get("/contacts", headers=h).json()
    assert [c["name"] for c in over["favourites"]] == ["Sara Ahmed Hassan"]
    assert [c["name"] for c in client.get("/contacts/search", params={"q": "sara"}, headers=h).json()] == ["Sara Ahmed Hassan"]
    assert client.delete(f"/contacts/{sara.user_id}/favourite", headers=h).status_code == 200
    assert client.get("/contacts", headers=h).json()["favourites"] == []
    # cannot star myself
    me_id = client.get("/users/me", headers=h).json()["user_id"]
    assert err(client.put(f"/contacts/{me_id}/favourite", headers=h))["code"] == "CANNOT_SEND_TO_SELF"
    # remove a saved contact
    client.post("/contacts/match", json={"contacts": [{"name": "Omar KL", "phones": [OMAR]}]}, headers=h)
    assert [c["name"] for c in client.get("/contacts", headers=h).json()["contacts"]] == ["Omar KL"]
    assert client.delete(f"/contacts/{omar.user_id}", headers=h).status_code == 200
    assert client.get("/contacts", headers=h).json()["contacts"] == []


def test_frozen_or_deleted_users_are_not_shown(client):
    make_user(ME, "Mohamed Ali")
    make_user(SARA, "Sara Ahmed", active=False)  # frozen wallet
    make_user(OMAR, "Omar Yusuf", balance="0")
    h = login_header(client, ME)
    r = client.post("/contacts/match", json={"contacts": [{"name": "S", "phones": [SARA]}, {"name": "O", "phones": [OMAR]}]}, headers=h)
    assert [c["name"] for c in r.json()] == ["O"]
    # Omar deletes his account: he disappears from my contacts
    client.post("/auth/account/delete", json={"password": PASSWORD, "pin": PIN}, headers=login_header(client, OMAR))
    assert client.get("/contacts", headers=h).json()["contacts"] == []
    with SessionLocal() as s:
        assert s.scalars(select(SavedContact)).all() == []


def test_match_is_rate_limited(client, limits_on):
    make_user(ME, "Mohamed Ali")
    h = login_header(client, ME)
    for _ in range(rate_limit.CONTACT_MATCH.max_hits):
        assert client.post("/contacts/match", json={"contacts": []}, headers=h).status_code == 200
    assert err(client.post("/contacts/match", json={"contacts": []}, headers=h))["code"] == "RATE_LIMITED"
