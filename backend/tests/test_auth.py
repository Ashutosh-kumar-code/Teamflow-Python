BODY = {"email": "Asha@Example.com", "full_name": "Asha", "password": "password123"}


def test_register_login_and_me(client):
    r = client.post("/api/auth/register", json=BODY)
    assert r.status_code == 201
    assert r.json()["email"] == "asha@example.com"
    assert "password" not in r.text

    tokens = client.post("/api/auth/login", json=BODY).json()
    me = client.get(
        "/api/auth/me", headers={"Authorization": f"Bearer {tokens['access_token']}"}
    )
    assert me.json()["full_name"] == "Asha"


def test_duplicate_email_and_bad_password(client):
    client.post("/api/auth/register", json=BODY)
    assert client.post("/api/auth/register", json=BODY).status_code == 409
    bad = {**BODY, "password": "wrong-password"}
    assert client.post("/api/auth/login", json=bad).status_code == 401
    short = {**BODY, "email": "b@example.com", "password": "short"}
    assert client.post("/api/auth/register", json=short).status_code == 422


def test_token_types_are_not_interchangeable(client):
    client.post("/api/auth/register", json=BODY)
    tokens = client.post("/api/auth/login", json=BODY).json()
    refresh_as_access = {"Authorization": f"Bearer {tokens['refresh_token']}"}
    assert client.get("/api/auth/me", headers=refresh_as_access).status_code == 401
    r = client.post("/api/auth/refresh", json={"refresh_token": tokens["access_token"]})
    assert r.status_code == 401
    r = client.post("/api/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert r.status_code == 200
