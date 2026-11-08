"""Run one .sql file against the database in DATABASE_URL.

The whole file runs inside one transaction: if any statement fails,
nothing is changed.

Usage (from the backend folder):
    .venv\\Scripts\\python.exe scripts/run_sql.py ../docs/migrations/002_lockout_and_cash_reload.sql
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.database import engine  # noqa: E402


def main() -> None:
    if len(sys.argv) != 2:
        print("Usage: python scripts/run_sql.py <file.sql>")
        sys.exit(1)

    path = Path(sys.argv[1])
    sql = path.read_text(encoding="utf-8-sig")  # utf-8-sig also accepts a BOM

    with engine.begin() as conn:  # begin() = commit at the end, rollback on error
        conn.exec_driver_sql(sql)

    print(f"OK: ran {path.name} on database '{engine.url.database}'")


if __name__ == "__main__":
    main()
