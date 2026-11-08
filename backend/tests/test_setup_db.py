"""Deployment helpers: database URL format, setup_db on an empty database, security headers."""
import importlib

from fastapi.testclient import TestClient
from sqlalchemy import func, inspect, select

from app.database import SessionLocal, engine
from app.main import app
from app.models import User


def test_neon_style_url_is_converted(monkeypatch):
    import app.config as config

    monkeypatch.setenv("DATABASE_URL", "postgresql://u:p@ep-x.neon.tech/neondb?sslmode=require")
    assert config._database_url() == "postgresql+psycopg://u:p@ep-x.neon.tech/neondb?sslmode=require"
    monkeypatch.setenv("DATABASE_URL", "postgres://u:p@host/db")
    assert config._database_url() == "postgresql+psycopg://u:p@host/db"
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://u:p@host/db")
    assert config._database_url() == "postgresql+psycopg://u:p@host/db"


def test_setup_db_creates_tables_and_seed_on_empty_database():
    # make the test database empty (the test database only: name ends with _test)
    assert engine.url.database.endswith("_test")
    with engine.begin() as conn:
        conn.exec_driver_sql("DROP SCHEMA public CASCADE")
        conn.exec_driver_sql("CREATE SCHEMA public")
    assert inspect(engine).get_table_names() == []

    setup_db = importlib.import_module("scripts.setup_db")
    setup_db.main(seed=True)
    assert "money_requests" in inspect(engine).get_table_names()
    with SessionLocal() as s:
        users = s.scalar(select(func.count()).select_from(User))
    assert users > 5

    setup_db.main(seed=True)  # second run changes nothing
    with SessionLocal() as s:
        assert s.scalar(select(func.count()).select_from(User)) == users


def test_security_headers():
    r = TestClient(app).get("/health")
    assert r.headers["X-Content-Type-Options"] == "nosniff"
    assert r.headers["X-Frame-Options"] == "DENY"
    r = TestClient(app).get("/api/v1/sms/shortcode")
    assert r.headers["Cache-Control"] == "no-store"
