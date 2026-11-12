import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, computed_field

from app.schemas.common import Language
from app.utils.phone import local_format


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user_id: uuid.UUID
    phone_number: str
    full_name: str
    email: str
    date_of_birth: date
    nationality: str
    id_type: str
    language: str
    is_verified: bool
    kyc_status: str = "verified"
    is_merchant: bool
    role: str
    created_at: datetime

    @computed_field
    @property
    def phone_local(self) -> str:
        """Phone as people in Sudan write it, e.g. 0912345678."""
        return local_format(self.phone_number)


class LanguageIn(BaseModel):
    language: Language
