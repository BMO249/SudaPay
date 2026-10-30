import re
from datetime import date
from typing import Literal

from pydantic import BaseModel, EmailStr, field_validator

PHONE_RE = re.compile(r"^\+\d{8,14}$")


def _check_phone(v: str) -> str:
    v = v.strip().replace(" ", "")
    if not PHONE_RE.match(v):
        raise ValueError("Phone must be in international format, e.g. +249912345678")
    return v


class OtpRequestIn(BaseModel):
    phone: str

    _phone = field_validator("phone")(_check_phone)


class OtpVerifyIn(BaseModel):
    phone: str
    code: str

    _phone = field_validator("phone")(_check_phone)

    @field_validator("code")
    @classmethod
    def code_six_digits(cls, v: str) -> str:
        if not re.fullmatch(r"\d{6}", v):
            raise ValueError("Code must be 6 digits")
        return v


class RegisterToken(BaseModel):
    registration_token: str


class RegisterIn(BaseModel):
    registration_token: str
    full_name: str
    email: EmailStr
    date_of_birth: date
    password: str
    nationality: str
    id_type: Literal["passport", "national_id"]
    pin: str
    language: Literal["ar", "en"] = "ar"

    @field_validator("password")
    @classmethod
    def password_len(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters")
        return v

    @field_validator("pin")
    @classmethod
    def pin_six_digits(cls, v: str) -> str:
        if not re.fullmatch(r"\d{6}", v):
            raise ValueError("PIN must be 6 digits")
        return v


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


class MessageOut(BaseModel):
    message: str