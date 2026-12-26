from __future__ import annotations

import os
import tempfile
from pathlib import Path
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Configure isolated test settings BEFORE importing app modules
_TMP_DIR = tempfile.mkdtemp(prefix="pramaanix_test_")
os.environ["APP_ENV"] = "test"
os.environ["SECRET_KEY"] = "test-secret-key-for-automated-pytest-suite-only-0123456789"
os.environ["EVIDENCE_STORAGE_DIR"] = str(Path(_TMP_DIR) / "evidence")
os.environ["AUTO_CREATE_SCHEMA"] = "false"
os.environ["AUTO_SEED_CATALOG"] = "false"

from app.core.config import get_settings

get_settings.cache_clear()

from app.db.base import Base
import app.db.models  # noqa: F401
from app.db.session import get_db
from app.main import create_app
from app.services.catalog import seed_regulatory_catalog


@pytest.fixture()
def test_db_session():
    db_file = Path(_TMP_DIR) / f"test_{os.urandom(4).hex()}.db"
    url = f"sqlite:///{db_file}"
    eng = create_engine(url, connect_args={"check_same_thread": False}, future=True)
    Base.metadata.create_all(bind=eng)
    TestingSession = sessionmaker(bind=eng, autoflush=False, autocommit=False, expire_on_commit=False)
    session = TestingSession()
    seed_regulatory_catalog(session)
    try:
        yield session, TestingSession
    finally:
        session.close()
        eng.dispose()
        if db_file.exists():
            db_file.unlink()


@pytest.fixture()
def client(test_db_session) -> Generator[TestClient, None, None]:
    _, TestingSession = test_db_session
    app = create_app()

    def _override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as c:
        yield c


def register_and_headers(client: TestClient, org_name: str, email: str, password: str = "StrongPass!123") -> tuple[dict, dict]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "organization_name": org_name,
            "full_name": "Org Admin",
            "email": email,
            "password": password,
        },
    )
    assert res.status_code == 201, res.text
    data = res.json()["data"]
    return {"Authorization": f"Bearer {data['accessToken']}"}, data
