"""Sudan phone numbers.

Users can type 0912345678, 912345678, 249912345678 or +249912345678.
We always store one form: +249 followed by 9 digits, e.g. +249912345678.
Sudan mobile numbers start with 9 or 1 after the country code.
"""
import re

_SUDAN_MOBILE = re.compile(r"^\+249[19]\d{8}$")


def normalize_phone(raw: str) -> str | None:
    """Return the phone in +249XXXXXXXXX form, or None if it is not a valid Sudan mobile."""
    if raw is None:
        return None
    digits = re.sub(r"[\s\-()]", "", str(raw))

    if digits.startswith("00249"):
        digits = "+" + digits[2:]
    elif digits.startswith("249"):
        digits = "+" + digits
    elif digits.startswith("0") and len(digits) == 10:
        digits = "+249" + digits[1:]
    elif len(digits) == 9 and digits[0] in "19":
        digits = "+249" + digits

    return digits if _SUDAN_MOBILE.match(digits) else None


def local_format(phone: str) -> str:
    """+249912345678 -> 0912345678 (how people in Sudan write it)."""
    return "0" + phone[4:] if phone.startswith("+249") else phone
