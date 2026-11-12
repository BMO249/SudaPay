"""Prepare a database for SudaPay.

- If the tables do not exist yet: create them from docs/sudapay_schema.sql.
- Always: add what the system needs (SudaPay revenue wallet, billers).
- With --seed: also add the demo accounts and data (only what is missing).

It never deletes anything, so it is safe to run on every server start.
On Render the start command runs it before the API starts.

Usage (from the backend folder):
    .venv\\Scripts\\python.exe scripts/setup_db.py --seed
"""
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND))

from sqlalchemy import inspect  # noqa: E402

from app.database import engine  # noqa: E402

SCHEMA = BACKEND.parent / "docs" / "sudapay_schema.sql"
MIGRATIONS = BACKEND.parent / "docs" / "migrations"
# From 006 on, every migration can run many times (IF NOT EXISTS), so it runs on each start.
REPEATABLE_FROM = 6


def main(seed: bool) -> None:
    tables = set(inspect(engine).get_table_names())
    if "users" not in tables:
        with engine.begin() as conn:  # one transaction: all tables or none
            conn.exec_driver_sql(SCHEMA.read_text(encoding="utf-8-sig"))
        print(f"Created all tables in database '{engine.url.database}'.")
    else:
        print("Tables already exist. Nothing to create.")
        print("(An old database from before v5 needs the files in docs/migrations.)")
    apply_migrations()
    normalize_phones()

    import seed as data

    data.main(demo=seed)  # without --seed: no demo people, only system accounts
    promote_owner()


def apply_migrations() -> None:
    for f in sorted(MIGRATIONS.glob("*.sql")):
        if int(f.name[:3]) >= REPEATABLE_FROM:
            with engine.begin() as conn:
                conn.exec_driver_sql(f.read_text(encoding="utf-8-sig"))
            print(f"Migration {f.name}: up to date.")


def normalize_phones() -> None:
    """Every phone number must be in E.164 form (+249912345678, +60123456789).
    Old rows in another form are rewritten. A row whose E.164 form is already used
    by another account, or that is not a valid number, is only reported."""
    from sqlalchemy import select, update

    from app.models import User
    from app.utils.phone import normalize_phone

    fixed, problems = 0, []
    with engine.begin() as conn:
        rows = conn.execute(select(User.user_id, User.phone_number, User.role)).all()
        used = {r.phone_number for r in rows}
        for r in rows:
            if r.role in ("system", "biller"):
                continue  # internal accounts have no real phone number
            good = normalize_phone(r.phone_number)
            if good == r.phone_number:
                continue
            if good is None or good in used:
                problems.append(str(r.user_id))
                continue
            conn.execute(update(User).where(User.user_id == r.user_id).values(phone_number=good))
            used.add(good)
            fixed += 1
    print(f"Phone numbers: {len(rows)} checked, {fixed} changed to E.164, {len(problems)} need a manual check.")
    for user_id in problems:
        print(f"  check user {user_id}")


def promote_owner() -> None:
    """If the owner (OWNER_PHONE) has already registered, make sure the account is the owner."""
    from sqlalchemy import update

    from app.config import settings
    from app.models import User

    if not settings.OWNER_PHONE:
        return
    with engine.begin() as conn:
        done = conn.execute(
            update(User).where(User.phone_number == settings.OWNER_PHONE, User.role.in_(["customer", "agent"]))
            .values(role="admin", is_merchant=False)
        ).rowcount
    if done:
        print("The owner account is ready.")


if __name__ == "__main__":
    main(seed="--seed" in sys.argv)
