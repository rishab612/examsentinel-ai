import os
import tempfile
from pathlib import Path

import pytest

directory = tempfile.TemporaryDirectory()
os.environ.update(
    DATA_DIR=directory.name,
    DATABASE_URL="sqlite:///" + Path(directory.name, "test.db").as_posix(),
    APP_ENV="test",
    SMTP_HOST="",
    TEST_MAIL="1",
    PUBLIC_ORIGIN="http://127.0.0.1:8000",
)
from fastapi.testclient import TestClient

from backend.db import Base, engine, migrate
from backend.main import app, limits


class Client(TestClient):
    def __init__(self):
        super().__init__(app, base_url="http://127.0.0.1:8000")

    def api(self, path, b=None, status=200):
        r = (
            self.get("/api/v1/" + path)
            if b is None
            else self.post("/api/v1/" + path, json=b)
        )
        assert r.status_code == status, (path, r.text[:500])
        obj = r.json()
        if isinstance(obj, dict) and "csrf" in obj:
            self.headers["x-csrf"] = obj["csrf"]
        return obj

    def accept(self, link):
        import secrets

        self.password = secrets.token_urlsafe(20)
        self.user = self.api(
            "auth/verify", dict(token=link.split("/")[-1], password=self.password)
        )["user"]
        return self

    def invite(self, role, email=None):
        d = self.api(
            "invitations",
            dict(email=email or role + "@example.org", name=role, role=role),
        )
        return Client().accept(d["local_link"])

    def register(self, slug):
        import secrets

        token = secrets.token_urlsafe(16)
        link = self.api(
            "auth/register",
            dict(
                name="Admin",
                organization=slug,
                slug=slug,
                email="admin@example.org",
                password=token,
            ),
        )
        self.accept(link["local_link"])
        self.password = token
        return self


@pytest.fixture(autouse=True)
def clean():
    limits.clear()
    migrate()
    yield
    Base.metadata.drop_all(engine)
    with engine.begin() as c:
        c.exec_driver_sql("DROP TABLE schema_revision")
    engine.dispose()


@pytest.fixture
def admin():
    return Client().register("north")


@pytest.fixture
def candidate(admin):
    return admin.invite("candidate")
