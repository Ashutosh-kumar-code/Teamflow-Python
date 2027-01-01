import os

os.environ["CELERY_EAGER"] = "true"
os.environ["SMTP_HOST"] = ""
os.environ["ENVIRONMENT"] = "test"
os.environ["JWT_SECRET"] = "test-secret-test-secret-test-secret-123"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import tasks
from app.database import Base, get_db, make_engine
from app.main import app

# Set TEST_DATABASE_URL to run against PostgreSQL. Its tables are DROPPED.
TEST_URL = os.getenv("TEST_DATABASE_URL", "sqlite://")


@pytest.fixture
def client():
    kwargs = {"poolclass": StaticPool} if TEST_URL == "sqlite://" else {}
    engine = make_engine(TEST_URL, **kwargs)
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, expire_on_commit=False)

    def override():
        with Session() as db:
            yield db

    app.dependency_overrides[get_db] = override
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
    engine.dispose()


@pytest.fixture
def outbox(monkeypatch):
    sent = []
    monkeypatch.setattr(tasks.send_email, "delay", lambda to, subject, body: sent.append((to, subject)))
    return sent


@pytest.fixture
def make_user(client):
    def _make(name: str):
        email = f"{name}@example.com"
        body = {"email": email, "full_name": name.title(), "password": "password123"}
        user = client.post("/api/auth/register", json=body).json()
        token = client.post("/api/auth/login", json=body).json()["access_token"]
        return {**user, "headers": {"Authorization": f"Bearer {token}"}}

    return _make


@pytest.fixture
def world(client, make_user):
    """An org with an admin, a manager, a member, an outsider and one project."""
    admin, manager, member, outsider = (make_user(n) for n in ("admin", "manager", "member", "out"))
    org = client.post("/api/orgs", json={"name": "Acme"}, headers=admin["headers"]).json()
    for user, role in ((manager, "manager"), (member, "member")):
        r = client.post(
            f"/api/orgs/{org['id']}/members",
            json={"email": user["email"], "role": role},
            headers=admin["headers"],
        )
        assert r.status_code == 201, r.text
    project = client.post(
        f"/api/orgs/{org['id']}/projects", json={"name": "Website"}, headers=manager["headers"]
    ).json()
    return {
        "admin": admin,
        "manager": manager,
        "member": member,
        "outsider": outsider,
        "org": org,
        "project": project,
    }
