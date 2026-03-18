import asyncio
import os

from fastapi.testclient import TestClient

from iot_platform.main import create_app


class FakeMqtt:
    def __init__(self) -> None:
        self.published: list[tuple[str, dict[str, object]]] = []
        self.timeout_request_ids: set[str] = set()

    def publish_cmd(self, *, device_key: str, payload: dict[str, object]) -> None:
        self.published.append((device_key, payload))

    async def wait_for_ack(self, *, request_id: str, timeout_ms: int) -> object:
        if request_id in self.timeout_request_ids:
            raise asyncio.TimeoutError
        raise AssertionError("unexpected request_id")


def test_command_timeout_creates_alert() -> None:
    os.environ["DATABASE_URL"] = "sqlite://"
    os.environ["DB_AUTO_CREATE"] = "true"
    os.environ["JWT_SECRET"] = "test_secret_32_bytes_long________"
    os.environ["BOOTSTRAP_ADMIN_USERNAME"] = "admin"
    os.environ["BOOTSTRAP_ADMIN_PASSWORD"] = "admin_password"
    os.environ["CONTROL_ACK_TIMEOUT_MS"] = "1"
    os.environ["CONTROL_MAX_ATTEMPTS"] = "2"

    app = create_app()
    fake = FakeMqtt()
    fake.timeout_request_ids.add("req-timeout")
    app.state.mqtt = fake

    with TestClient(app) as client:
        login = client.post("/api/auth/login", json={"username": "admin", "password": "admin_password"})
        assert login.status_code == 200
        token = login.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        resp = client.post("/api/zones", json={"zone_key": "zone-1", "name": "Zone 1"}, headers=headers)
        assert resp.status_code == 201
        resp = client.post(
            "/api/devices",
            json={"device_key": "dev-1", "name": "Door 1", "device_type": "door", "zone_key": "zone-1"},
            headers=headers,
        )
        assert resp.status_code == 201

        resp = client.post(
            "/api/control/commands",
            json={"request_id": "req-timeout", "device_key": "dev-1", "command": "door.unlock", "params": {}},
            headers=headers,
        )
        assert resp.status_code == 200
        assert resp.json()["status"] == "timeout"

        resp = client.get("/api/alerts?status=open&limit=50&offset=0", headers=headers)
        assert resp.status_code == 200
        items = resp.json()["items"]
        alert = next(x for x in items if x["alert_type"] == "command.timeout")
        assert alert["request_id"] == "req-timeout"
        assert alert["device_key"] == "dev-1"

