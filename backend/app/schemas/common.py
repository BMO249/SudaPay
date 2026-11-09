"""Field types used by many schemas. The server checks every value itself."""
import re
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel

from app.utils.phone import normalize_phone


def _phone(v: str) -> str:
    p = normalize_phone(v)
    if p is None:
        raise ValueError("Enter a valid mobile number, for example 0912345678 or +60123456789")
    return p


def _pin(v: str) -> str:
    if not re.fullmatch(r"\d{6}", v):
        raise ValueError("PIN must be exactly 6 digits")
    return v


def _otp(v: str) -> str:
    if not re.fullmatch(r"\d{6}", v):
        raise ValueError("Code must be exactly 6 digits")
    return v


# Any accepted input is turned into +249XXXXXXXXX (Sudan) or +60XXXXXXXXX (Malaysia)
Phone = Annotated[str, AfterValidator(_phone)]
Pin = Annotated[str, AfterValidator(_pin)]
OtpCodeStr = Annotated[str, AfterValidator(_otp)]
Language = Literal["ar", "en"]


class MessageOut(BaseModel):
    message: str
