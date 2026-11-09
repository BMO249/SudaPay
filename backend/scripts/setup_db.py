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


def main(seed: bool) -> None:
    tables = set(inspect(engine).get_table_names())
    if "users" not in tables:
        with engine.begin() as conn:  # one transaction: all tables or none
            conn.exec_driver_sql(SCHEMA.read_text(encoding="utf-8-sig"))
        print(f"Created all tables in database '{engine.url.database}'.")
    else:
        print("Tables already exist. Nothing to create.")
        print("(An old database from before v5 needs the files in docs/migrations.)")

    import seed as data

    data.main(demo=seed)  # without --seed: no demo people, only system accounts


if __name__ == "__main__":
    main(seed="--seed" in sys.argv)
