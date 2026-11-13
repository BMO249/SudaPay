"""Transfer screen: search people, phone contacts, favourites."""
import uuid

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import User
from app.rate_limit import CONTACT_MATCH, client_ip, lookup_limit
from app.schemas.auth import DoneOut
from app.services import contact_service

router = APIRouter(prefix="/contacts", tags=["users"])


class ContactOut(BaseModel):
    user_id: str
    name: str            # the name saved in the user's phone, or the SudaPay name
    phone_local: str
    phone_masked: str
    is_merchant: bool
    is_contact: bool
    is_favourite: bool


class ContactsOverviewOut(BaseModel):
    favourites: list[ContactOut]
    contacts: list[ContactOut]
    recent: list[ContactOut]


class PickedContact(BaseModel):
    name: str = Field("", max_length=200)
    phones: list[str] = Field(default_factory=list, max_length=10)


class MatchIn(BaseModel):
    contacts: list[PickedContact] = Field(max_length=200)


@router.get("", response_model=ContactsOverviewOut, summary="Favourites, saved contacts and recent people")
def overview(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return contact_service.overview(db, user)


@router.get("/search", response_model=list[ContactOut], dependencies=[Depends(lookup_limit)],
            summary="Search by name (own contacts, favourites, recent) or by phone number (max 10)")
def search(q: str = Query(..., min_length=1, max_length=40), user: User = Depends(get_current_user),
           db: Session = Depends(get_db)):
    return contact_service.search(db, user, q)


@router.post("/match", response_model=list[ContactOut],
             summary="Phone contacts the user picked -> only the ones that use SudaPay (saved)")
def match(data: MatchIn, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    for key in (client_ip(request), f"user:{user.user_id}"):  # no bulk checking of numbers
        CONTACT_MATCH.check(key)
        CONTACT_MATCH.hit(key)
    return contact_service.match_contacts(db, user, [(c.name, c.phones) for c in data.contacts])


@router.delete("/{user_id}", response_model=DoneOut, summary="Remove a saved contact")
def remove(user_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    contact_service.remove_contact(db, user, user_id)
    return DoneOut()


@router.put("/{user_id}/favourite", response_model=DoneOut, summary="Mark as favourite (star)")
def add_favourite(user_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    contact_service.set_favourite(db, user, user_id, True)
    return DoneOut()


@router.delete("/{user_id}/favourite", response_model=DoneOut, summary="Remove the star")
def remove_favourite(user_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    contact_service.set_favourite(db, user, user_id, False)
    return DoneOut()
