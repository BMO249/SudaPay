import re
from datetime import date
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.schemas.common import Language, OtpCodeStr, Phone, Pin
from app.schemas.user import UserOut
from app.security import BCRYPT_MAX_BYTES


# ---------- OTP ----------
class OtpRequestIn(BaseModel):
    phone: Phone
    language: Language = "ar"  # language of the SMS text


class OtpRequestOut(BaseModel):
    message: str
    expires_in: int  # seconds until the code expires
    resend_in: int   # seconds until a new code can be requested


class OtpVerifyIn(BaseModel):
    phone: Phone
    code: OtpCodeStr


class RegistrationTokenOut(BaseModel):
    registration_token: str
    expires_in: int


# ---------- register ----------
def password_rules(v: str) -> str:
    """8+ characters, letters and numbers, at most 72 bytes (bcrypt)."""
    if len(v) < 8:
        raise ValueError("Password must be at least 8 characters")
    if len(v.encode("utf-8")) > BCRYPT_MAX_BYTES:
        raise ValueError("Password is too long")
    if not re.search(r"[A-Za-z؀-ۿ]", v) or not re.search(r"\d", v):
        raise ValueError("Password must contain letters and numbers")
    return v


def pin_rules(v: str) -> str:
    """No PIN that is easy to guess, like 111111 or 123456."""
    if len(set(v)) == 1 or v in "0123456789" or v in "9876543210":
        raise ValueError("PIN is too easy to guess. Avoid 111111 or 123456")
    return v


def _age(born: date, today: date) -> int:
    return today.year - born.year - ((today.month, today.day) < (born.month, born.day))


class RegisterIn(BaseModel):
    registration_token: str
    full_name: str = Field(min_length=3, max_length=100)
    email: EmailStr = Field(max_length=120)
    date_of_birth: date
    password: str
    nationality: str = Field(min_length=2, max_length=60)
    id_type: Literal["passport", "national_id"]
    pin: Pin
    language: Language = "ar"
    email_token: str | None = None  # from POST /auth/email/verify (the email code step)
    kyc_skipped: bool = False  # "Skip for now" on the ID photo / selfie step (only if ALLOW_KYC_SKIP)

    @field_validator("full_name")
    @classmethod
    def check_name(cls, v: str) -> str:
        v = " ".join(v.split())  # remove extra spaces
        parts = v.split(" ")
        if len(parts) < 2:
            raise ValueError("Enter your full name (first and last name)")
        if not all(ch.isalpha() or ch in " '-." for ch in v):
            raise ValueError("Name can only contain letters")
        return v

    @field_validator("email")
    @classmethod
    def lower_email(cls, v: str) -> str:
        return v.lower()

    @field_validator("date_of_birth")
    @classmethod
    def check_age(cls, v: date) -> date:
        age = _age(v, date.today())
        if age < 18:
            raise ValueError("You must be at least 18 years old")
        if age > 120:
            raise ValueError("Enter a valid date of birth")
        return v

    @field_validator("password")
    @classmethod
    def check_password(cls, v: str) -> str:
        return password_rules(v)

    @field_validator("nationality")
    @classmethod
    def clean_nationality(cls, v: str) -> str:
        return " ".join(v.split())

    @field_validator("pin")
    @classmethod
    def check_weak_pin(cls, v: str) -> str:
        return pin_rules(v)


# ---------- login / token ----------
class LoginIn(BaseModel):
    phone: Phone
    password: str = Field(min_length=1, max_length=200)


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int  # seconds
    user: UserOut


class PinIn(BaseModel):
    pin: Pin


class PinOkOut(BaseModel):
    valid: bool = True


# ---------- forgot password, change password, change PIN ----------
class ForgotIn(BaseModel):
    phone: Phone


class ForgotEmailIn(BaseModel):
    email: EmailStr


class EmailCodeVerifyIn(BaseModel):
    email: EmailStr
    code: OtpCodeStr


class RegEmailRequestIn(BaseModel):
    registration_token: str
    email: EmailStr = Field(max_length=120)
    language: Language = "ar"


class RegEmailVerifyIn(BaseModel):
    registration_token: str
    email: EmailStr = Field(max_length=120)
    code: OtpCodeStr


class EmailTokenOut(BaseModel):
    email_token: str
    expires_in: int


class EmailSentOut(BaseModel):
    email_sent: bool
    expires_in: int


class ResetVerifyIn(BaseModel):
    phone: Phone
    code: OtpCodeStr


class ResetTokenOut(BaseModel):
    reset_token: str
    expires_in: int  # seconds


class ResetPasswordIn(BaseModel):
    """The SMS code alone is not enough: the PIN proves it is really the owner."""

    reset_token: str
    pin: Pin
    new_password: str

    @field_validator("new_password")
    @classmethod
    def check_password(cls, v: str) -> str:
        return password_rules(v)


class ChangePasswordIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=200)
    new_password: str

    @field_validator("new_password")
    @classmethod
    def check_password(cls, v: str) -> str:
        return password_rules(v)


class ChangePinIn(BaseModel):
    current_pin: Pin
    new_pin: Pin

    @field_validator("new_pin")
    @classmethod
    def check_weak_pin(cls, v: str) -> str:
        return pin_rules(v)


class DeviceTokenOut(BaseModel):
    device_token: str
    expires_in: int  # seconds


class PinLoginIn(BaseModel):
    device_token: str = Field(min_length=10, max_length=2000)
    pin: Pin


class DeleteAccountIn(BaseModel):
    password: str = Field(min_length=1, max_length=200)
    pin: Pin


class PinForgotIn(BaseModel):
    password: str = Field(min_length=1, max_length=200)


class PinResetIn(BaseModel):
    code: OtpCodeStr
    new_pin: Pin

    @field_validator("new_pin")
    @classmethod
    def check_weak_pin(cls, v: str) -> str:
        return pin_rules(v)


class PinForgotOut(BaseModel):
    email_sent: bool
    email_hint: str  # e.g. a***@gmail.com, so the user knows where to look


class DoneOut(BaseModel):
    ok: bool = True
