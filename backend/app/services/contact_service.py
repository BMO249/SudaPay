"""Transfer screen: search, saved contacts, favourites and recent people.

Privacy rules:
- /contacts/match gets numbers the user picked from the phone's contacts. Only numbers of
  registered, active SudaPay users come back and are saved. Other numbers are never stored.
- The name shown is the name AS SAVED in the user's phone (display_name).
- Search never lists all users: names are searched only in the user's own contacts,
  favourites and recent people. A stranger is found only by typing their FULL number
  (the same as the existing "who owns this number" check before paying).
- At most 10 results.
"""
import uuid
from dataclasses import dataclass

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.errors import AppError
from app.models import FavouriteRecipient, SavedContact, Transaction, User, Wallet
from app.utils.phone import country_of, local_format, normalize_phone

RECIPIENT_ROLES = ("customer", "agent", "admin")  # system and biller wallets are not people
SEARCH_LIMIT = 10
RECENT_LIMIT = 10
MAX_MATCH_NUMBERS = 200
_ARABIC = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")


@dataclass
class Person:
    user: User
    name: str
    is_contact: bool = False
    is_favourite: bool = False
    is_recent: bool = False


def mask_phone(phone: str) -> str:
    """+249912345678 -> 091••••678, +60123456789 -> +6012•••789 (the middle is hidden)."""
    local = local_format(phone)
    head = 5 if local.startswith("+") else 3
    return local[:head] + "•" * max(0, len(local) - head - 3) + local[-3:]


def as_dict(p: Person) -> dict:
    return {
        "user_id": str(p.user.user_id),
        "name": p.name,
        "phone_local": local_format(p.user.phone_number),  # the user already knows this number
        "phone_masked": mask_phone(p.user.phone_number),
        "is_merchant": p.user.is_merchant,
        "is_contact": p.is_contact,
        "is_favourite": p.is_favourite,
    }


def _recipients(db: Session):
    """Users who can receive money: a person, active wallet, not deleted."""
    return (select(User).join(Wallet, Wallet.user_id == User.user_id)
            .where(User.role.in_(RECIPIENT_ROLES), Wallet.is_active.is_(True)))


def _known(db: Session, owner: User) -> dict[uuid.UUID, Person]:
    """The owner's own circle: saved contacts, favourites and recent people."""
    people: dict[uuid.UUID, Person] = {}
    for user, name in db.execute(
        _recipients(db).add_columns(SavedContact.display_name)
        .join(SavedContact, SavedContact.contact_user_id == User.user_id)
        .where(SavedContact.owner_user_id == owner.user_id)
    ).all():
        people[user.user_id] = Person(user, name, is_contact=True)
    for user in db.scalars(
        _recipients(db).join(FavouriteRecipient, FavouriteRecipient.contact_user_id == User.user_id)
        .where(FavouriteRecipient.owner_user_id == owner.user_id)
        .order_by(FavouriteRecipient.created_at.desc())
    ):
        people.setdefault(user.user_id, Person(user, user.full_name)).is_favourite = True
    for user in _recent_users(db, owner):
        people.setdefault(user.user_id, Person(user, user.full_name)).is_recent = True
    return people


def _recent_users(db: Session, owner: User) -> list[User]:
    last = (
        select(Transaction.receiver_wallet_id, func.max(Transaction.created_at).label("last_at"))
        .where(Transaction.sender_wallet_id == owner.wallet.wallet_id,
               Transaction.type.in_(("phone_transfer", "sms_transfer", "qr_payment", "request_payment")))
        .group_by(Transaction.receiver_wallet_id).subquery()
    )
    return list(db.scalars(
        _recipients(db).join(last, last.c.receiver_wallet_id == Wallet.wallet_id)
        .where(User.user_id != owner.user_id)
        .order_by(last.c.last_at.desc()).limit(RECENT_LIMIT)
    ))


def overview(db: Session, owner: User) -> dict:
    """Shown when the search box is empty: favourites, saved contacts, recent."""
    people = _known(db, owner)
    recent_order = [u.user_id for u in _recent_users(db, owner)]
    return {
        "favourites": [as_dict(p) for p in people.values() if p.is_favourite],
        "contacts": sorted((as_dict(p) for p in people.values() if p.is_contact), key=lambda d: d["name"].casefold()),
        "recent": [as_dict(people[i]) for i in recent_order if i in people],
    }


def search(db: Session, owner: User, query: str) -> list[dict]:
    q = " ".join(query.translate(_ARABIC).split())
    if not q:
        raise AppError("QUERY_EMPTY", "Type a name or a phone number.", 400)
    people = _known(db, owner)
    found: list[Person] = []
    if not any(ch.isalpha() for ch in q):
        digits = "".join(ch for ch in q if ch.isdigit())
        if digits:
            # the full number of anyone (like "who owns this number" before paying)
            phone = normalize_phone(q, country_of(owner.phone_number))
            if phone and phone != owner.phone_number:
                user = db.scalar(_recipients(db).where(User.phone_number == phone))
                if user is not None:
                    found.append(people.get(user.user_id) or Person(user, user.full_name))
            # part of a number: only people the owner already knows
            for p in people.values():
                number = p.user.phone_number.lstrip("+")
                if p not in found and (digits in number or digits in local_format(p.user.phone_number)):
                    found.append(p)
    else:
        needle = q.casefold()
        for p in people.values():
            if needle in p.name.casefold() or needle in p.user.full_name.casefold():
                found.append(p)
        found.sort(key=lambda p: (not p.is_favourite, not p.name.casefold().startswith(needle), p.name.casefold()))
    return [as_dict(p) for p in found[:SEARCH_LIMIT]]


def match_contacts(db: Session, owner: User, contacts: list[tuple[str, list[str]]]) -> list[dict]:
    """Numbers picked from the phone's contacts -> the ones that belong to SudaPay users (saved)."""
    country = country_of(owner.phone_number)
    wanted: dict[str, str] = {}  # E.164 number -> name in the owner's phone
    for name, phones in contacts:
        for raw in phones:
            phone = normalize_phone(raw, country)
            if phone and phone != owner.phone_number and phone not in wanted:
                wanted[phone] = " ".join((name or "").split())[:100]
            if len(wanted) >= MAX_MATCH_NUMBERS:
                break
    if not wanted:
        return []
    users = list(db.scalars(_recipients(db).where(User.phone_number.in_(list(wanted)))))
    for user in users:
        display = wanted[user.phone_number] or user.full_name
        stmt = insert(SavedContact).values(owner_user_id=owner.user_id, contact_user_id=user.user_id,
                                           display_name=display)
        db.execute(stmt.on_conflict_do_update(index_elements=["owner_user_id", "contact_user_id"],
                                              set_={"display_name": display}))
    db.commit()
    favourites = set(db.scalars(select(FavouriteRecipient.contact_user_id)
                                .where(FavouriteRecipient.owner_user_id == owner.user_id)))
    return [as_dict(Person(u, wanted[u.phone_number] or u.full_name, is_contact=True,
                           is_favourite=u.user_id in favourites)) for u in users]


def _target(db: Session, owner: User, user_id: uuid.UUID) -> User:
    if user_id == owner.user_id:
        raise AppError("CANNOT_SEND_TO_SELF", "You cannot send money to yourself.")
    user = db.scalar(_recipients(db).where(User.user_id == user_id))
    if user is None:
        raise AppError("RECIPIENT_NOT_FOUND", "No SudaPay account uses this phone number.", 404)
    return user


def set_favourite(db: Session, owner: User, user_id: uuid.UUID, on: bool) -> None:
    if on:
        _target(db, owner, user_id)
        db.execute(insert(FavouriteRecipient).values(owner_user_id=owner.user_id, contact_user_id=user_id)
                   .on_conflict_do_nothing())
    else:
        db.execute(delete(FavouriteRecipient).where(FavouriteRecipient.owner_user_id == owner.user_id,
                                                    FavouriteRecipient.contact_user_id == user_id))
    db.commit()


def remove_contact(db: Session, owner: User, user_id: uuid.UUID) -> None:
    db.execute(delete(SavedContact).where(SavedContact.owner_user_id == owner.user_id,
                                          SavedContact.contact_user_id == user_id))
    db.commit()


def forget_user(db: Session, user: User) -> None:
    """Account deletion: remove the user's contacts and favourites, and the user from everyone's lists."""
    for table in (SavedContact, FavouriteRecipient):
        db.execute(delete(table).where((table.owner_user_id == user.user_id) | (table.contact_user_id == user.user_id)))
