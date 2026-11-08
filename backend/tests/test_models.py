"""The SQLAlchemy models must match the real tables.

1. Test database (built from docs/sudapay_schema.sql) == models
2. Dev database (built from v2 + migrations) == test database
"""
import pytest
from sqlalchemy import create_engine, inspect

from app.database import Base, engine
import app.models  # noqa: F401  (registers all models on Base)
from tests.conftest import DEV_URL


def _columns(insp, table: str) -> dict:
    return {c["name"]: c["nullable"] for c in insp.get_columns(table)}


def test_all_tables_have_a_model():
    insp = inspect(engine)
    assert set(insp.get_table_names()) == set(Base.metadata.tables)


@pytest.mark.parametrize("table", sorted(Base.metadata.tables))
def test_model_columns_match_schema(table):
    db_cols = _columns(inspect(engine), table)
    model_cols = {c.name: c.nullable for c in Base.metadata.tables[table].columns}
    assert db_cols == model_cols


def test_dev_database_matches_schema_file():
    dev = create_engine(DEV_URL)
    try:
        dev_insp = inspect(dev)
        test_insp = inspect(engine)
        assert set(dev_insp.get_table_names()) == set(test_insp.get_table_names())
        for table in test_insp.get_table_names():
            assert _columns(dev_insp, table) == _columns(test_insp, table), table
    finally:
        dev.dispose()
