"""Malaysia mobile numbers (+60) next to Sudan numbers (+249)."""
from decimal import Decimal

import pytest

from app.utils.phone import MALAYSIA, SUDAN, country_of, local_format, normalize_phone
from tests.helpers import PIN, balance_of, last_otp, login_header, make_user, registration_body

SD_USER, MY_USER, MY_USER2 = "+249911111111", "+60123456789", "+601122334455"


@pytest.mark.parametrize("raw,expected", [
    ("+60123456789", "+60123456789"),
    ("+60 12-345 6789", "+60123456789"),
    ("0060123456789", "+60123456789"),
    ("60123456789", "+60123456789"),
    ("+601122334455", "+601122334455"),     # 011 numbers have one digit more
    ("+60198765432", "+60198765432"),
    ("+249912345678", "+249912345678"),
    ("0912345678", "+249912345678"),        # local numbers are Sudan by default
    ("0123456789", "+249123456789"),
    ("249912345678", "+249912345678"),
])
def test_normalize(raw, expected):
    assert normalize_phone(raw) == expected


@pytest.mark.parametrize("raw", [
    "+6012345678",       # too short
    "+601234567890",     # too long for 012
    "+60312345678",      # landline (03), not mobile
    "+6011234567",       # 011 needs 8 digits after it
    "+44123456789",      # other country
    "+249812345678",
])
def test_invalid(raw):
    assert normalize_phone(raw) is None


def test_local_number_in_malaysia():
    assert normalize_phone("0123456789", MALAYSIA) == "+60123456789"
    assert normalize_phone("0112233 4455", MALAYSIA) == "+601122334455"
    assert normalize_phone("0912345678", MALAYSIA) is None   # not a Malaysia number
    assert country_of("+60123456789") == MALAYSIA and country_of("+249912345678") == SUDAN


def test_display_form():
    assert local_format("+249912345678") == "0912345678"
    assert local_format("+60123456789") == "+60123456789"   # keeps the code, no mix-up


def test_register_with_malaysia_number(client):
    r = client.post("/auth/otp/request", json={"phone": "+60 12-345 6789", "language": "en"})
    assert r.status_code == 200, r.text
    r = client.post("/auth/otp/verify", json={"phone": MY_USER, "code": last_otp(MY_USER)})
    assert r.status_code == 200, r.text
    r = client.post("/auth/register", json=registration_body(r.json()["registration_token"],
                                                              nationality="Malaysian"))
    assert r.status_code == 201, r.text
    assert r.json()["user"]["phone_local"] == "+60123456789"
    r = client.post("/auth/login", json={"phone": "+60123456789", "password": "Secret123"})
    assert r.status_code == 200


def test_send_between_sudan_and_malaysia(client):
    make_user(SD_USER, "Ahmed Hassan", "1000")
    make_user(MY_USER, "Aisha Rahman", "500")
    h_sd, h_my = login_header(client, SD_USER), login_header(client, MY_USER)

    r = client.get("/users/lookup", params={"phone": "+60123456789"}, headers=h_sd)
    assert r.json()["full_name"] == "Aisha Rahman" and r.json()["phone_local"] == "+60123456789"

    r = client.post("/transfers/phone", json={"phone": "+60123456789", "amount": "200", "pin": PIN}, headers=h_sd)
    assert r.status_code == 201, r.text
    assert r.json()["receiver_phone"] == "+60123456789"
    r = client.post("/transfers/phone", json={"phone": "0911111111", "amount": "50", "pin": PIN}, headers=h_my)
    assert r.status_code == 201, r.text
    assert balance_of(SD_USER) == Decimal("850.00") and balance_of(MY_USER) == Decimal("650.00")


def test_send_inside_malaysia(client):
    make_user(MY_USER, "Aisha Rahman", "500")
    make_user(MY_USER2, "Lim Wei", "0")
    h = login_header(client, MY_USER)
    r = client.post("/transfers/phone", json={"phone": "+60 11-2233 4455", "amount": "100", "pin": PIN}, headers=h)
    assert r.status_code == 201, r.text
    assert balance_of(MY_USER2) == Decimal("100.00")


def test_sms_from_malaysia_uses_local_numbers(client):
    make_user(MY_USER, "Aisha Rahman", "500")
    make_user(MY_USER2, "Lim Wei", "0")
    # a Malaysian user types the receiver the Malaysian way: 011-2233 4455
    r = client.post("/sms/inbound", json={"from_phone": "+60123456789", "body": f"SEND 100 01122334455 {PIN}"})
    assert r.status_code == 200
    assert "You sent 100.00 SDG to Lim Wei" in r.json()["reply"]
    assert balance_of(MY_USER2) == Decimal("100.00")
