import os

from fastapi.testclient import TestClient

from iot_platform.main import create_app


def test_healthz() -> None:
    app = create_app()
    client = TestClient(app)

    resp = client.get("/healthz")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


class FakeMqttStatus:
    host = "127.0.0.1"
    port = 11883
    started = True
    connected = True


def test_deps_health_requires_auth_and_returns_mqtt() -> None:
    os.environ["DATABASE_URL"] = "sqlite://"
    os.environ["DB_AUTO_CREATE"] = "true"
    os.environ["JWT_SECRET"] = "test_secret_32_bytes_long________"
    os.environ["BOOTSTRAP_ADMIN_USERNAME"] = "admin"
    os.environ["BOOTSTRAP_ADMIN_PASSWORD"] = "admin_password"

    app = create_app()
    app.state.mqtt = FakeMqttStatus()

    with TestClient(app) as client:
        resp = client.get("/api/health/deps")
        assert resp.status_code == 401

        login = client.post(
            "/api/auth/login",
            json={"username": "admin", "password": "admin_password"},
        )
        assert login.status_code == 200
        headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

        resp = client.get("/api/health/deps", headers=headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["postgres"]["ok"] is True
        assert body["mqtt"] == {
            "enabled": True,
            "started": True,
            "connected": True,
            "host": "127.0.0.1",
            "port": 11883,
        }
