"""Mobile numbers for Sudan (+249) and Malaysia (+60).

We always store one form (E.164): a plus, the country code and the number.
    Sudan:    +249 and 9 digits that start with 9 or 1   e.g. +249912345678
    Malaysia: +60 and 9 or 10 digits that start with 1   e.g. +60123456789, +601123456789

People type numbers in many ways. A number with a country code
(+249..., 00249..., 249..., +60..., 0060..., 60...) is clear.
A local number (0912345678 or 0123456789) is read in `default_country`.
This matters because 0123456789 is a valid number in BOTH countries.
The app sends numbers with the country code, so only SMS and old clients
use the default.
"""
import re

SUDAN = "SD"
MALAYSIA = "MY"

_SUDAN_MOBILE = re.compile(r"^\+249[19]\d{8}$")
# 011 numbers have 8 digits after the prefix, the others (010, 012 ... 019) have 7
_MALAYSIA_MOBILE = re.compile(r"^\+60(11\d{8}|1[02-9]\d{7})$")


_ARABIC_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")


def _valid(phone: str) -> bool:
    return bool(_SUDAN_MOBILE.match(phone) or _MALAYSIA_MOBILE.match(phone))


def normalize_phone(raw: str, default_country: str = SUDAN) -> str | None:
    """Return the number in +<country><number> form, or None if it is not a valid mobile."""
    if raw is None:
        return None
    d = str(raw).translate(_ARABIC_DIGITS)
    d = re.sub(r"[\s\-().\u200e\u200f\u202a-\u202e]", "", d)  # spaces, dashes, brackets, direction marks
    if d.startswith("00"):
        d = "+" + d[2:]
    # a 0 typed after the country code: +2490912345678 -> +249912345678, 600123456789 -> 60123456789
    for cc in ("249", "60"):
        for lead in ("+" + cc + "0", cc + "0"):
            if d.startswith(lead):
                d = d[: len(lead) - 1] + d[len(lead):]
                break

    if d.startswith("+"):
        pass                                        # already has a country code
    elif d.startswith("249") and len(d) == 12:
        d = "+" + d
    elif d.startswith("601") and len(d) in (11, 12):
        d = "+" + d
    elif default_country == MALAYSIA:
        if d.startswith("0"):
            d = "+60" + d[1:]                       # 0123456789 -> +60123456789
        elif d.startswith("1"):
            d = "+60" + d
    else:
        if d.startswith("0") and len(d) == 10:
            d = "+249" + d[1:]                      # 0912345678 -> +249912345678
        elif len(d) == 9 and d[0] in "19":
            d = "+249" + d

    return d if _valid(d) else None


def country_of(phone: str) -> str:
    """+249... -> 'SD', +60... -> 'MY'."""
    return MALAYSIA if phone.startswith("+60") else SUDAN


def local_format(phone: str) -> str:
    """How the number is shown and typed back.

    Sudan numbers keep the short local form (+249912345678 -> 0912345678),
    so everything that worked before still works. Malaysia numbers keep the
    country code (+60123456789), so they cannot be mixed up with Sudan numbers."""
    return "0" + phone[4:] if phone.startswith("+249") else phone
