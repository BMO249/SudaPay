"""Test setup.

Tests never touch the real 'sudapay' database. They use '<name>_test'
(for example 'sudapay_test'). At the start of the test run we:
  1. create the test database if it does not exist,
  2. empty it,
  3. build all tables from docs/sudapay_schema.sql.
"""
import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

BACKEND = Path(__file__).resolve().parent.parent
SCHEMA_SQL = BACKEND.parent / "docs" / "sudapay_schema.sql"

# Point the app at the test database BEFORE any 'app' module is imported.
load_dotenv(BACKEND / ".env")
DEV_URL = make_url(os.environ["DATABASE_URL"])
TEST_URL = DEV_URL.set(database=f"{DEV_URL.database}_test")
os.environ["DATABASE_URL"] = TEST_URL.render_as_string(hide_password=False)
os.environ["BCRYPT_ROUNDS"] = "4"  # fast hashing in tests only
os.environ["RATE_LIMIT_ENABLED"] = "false"  # test_security.py turns it on where needed
os.environ["EMAIL_CODE_REQUIRED"] = "false"  # test_email_codes.py turns it on


def _create_test_database() -> None:
    admin = create_engine(DEV_URL.set(database="postgres"), isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        exists = conn.execute(
            text("SELECT 1 FROM pg_database WHERE datname = :n"), {"n": TEST_URL.database}
        ).scalar()
        if not exists:
            conn.exec_driver_sql(f'CREATE DATABASE "{TEST_URL.database}"')
    admin.dispose()


def _rebuild_schema() -> None:
    # Safety check: only ever reset a database whose name ends with _test.
    assert TEST_URL.database.endswith("_test"), "refusing to reset a non-test database"
    eng = create_engine(TEST_URL)
    with eng.begin() as conn:
        conn.exec_driver_sql("DROP SCHEMA IF EXISTS public CASCADE")
        conn.exec_driver_sql("CREATE SCHEMA public")
        conn.exec_driver_sql(SCHEMA_SQL.read_text(encoding="utf-8-sig"))
    eng.dispose()


def pytest_sessionstart(session) -> None:
    _create_test_database()
    _rebuild_schema()


# ---------- fixtures ----------
import pytest  # noqa: E402


@pytest.fixture(autouse=True)
def clean_db():
    """Every test starts with empty tables."""
    from app.database import engine

    with engine.begin() as conn:
        tables = conn.exec_driver_sql(
            "SELECT string_agg(quote_ident(tablename), ', ') FROM pg_tables WHERE schemaname = 'public'"
        ).scalar()
        conn.exec_driver_sql(f"TRUNCATE {tables} CASCADE")
    yield


@pytest.fixture
def client():
    from fastapi.testclient import TestClient

    from app.main import app

    # paths in tests are written without the /api/v1 prefix
    return TestClient(app, base_url="http://testserver/api/v1")


@pytest.fixture
def db():
    from app.database import SessionLocal

    session = SessionLocal()
    yield session
    session.close()
