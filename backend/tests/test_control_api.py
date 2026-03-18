import asyncio
import os

from fastapi.testclient import TestClient

from iot_platform.main import create_app
from iot_platform.mqtt import CmdAck


class FakeMqtt:
    def __init__(self) -> None:
        self.published: list[tuple[str, dict[str, object]]] = []
        self.acks: dict[str, CmdAck] = {}
        self.timeout_request_ids: set[str] = set()

    def publish_cmd(self, *, device_key: str, payload: dict[str, object]) -> None:
        self.published.append((device_key, payload))

    async def wait_for_ack(self, *, request_id: str, timeout_ms: int) -> CmdAck:
        if request_id in self.timeout_request_ids:
            raise asyncio.TimeoutError
        return self.acks[request_id]


def _make_app() -> object:
    os.environ["DATABASE_URL"] = "sqlite://"
    os.environ["DB_AUTO_CREATE"] = "true"
    os.environ["JWT_SECRET"] = "test_secret_32_bytes_long________"
    os.environ["BOOTSTRAP_ADMIN_USERNAME"] = "admin"
    os.environ["BOOTSTRAP_ADMIN_PASSWORD"] = "admin_password"
    os.environ["CONTROL_ACK_TIMEOUT_MS"] = "1"
    os.environ["CONTROL_MAX_ATTEMPTS"] = "3"
    return create_app()


def test_control_idempotent_request_id() -> None:
    app = _make_app()
    fake = FakeMqtt()
    app.state.mqtt = fake

    fake.acks["req-1"] = CmdAck(
        device_key="dev-1",
        request_id="req-1",
        status="ok",
        detail=None,
        ts_ms=1710000000000,
        raw={"request_id": "req-1", "status": "ok", "ts": 1710000000000},
    )

    with TestClient(app) as client:
        login = client.post("/api/auth/login", json={"username": "admin", "password": "admin_password"})
        assert login.status_code == 200
        token = login.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # prepare zone + device
        resp = client.post("/api/zones", json={"zone_key": "zone-1", "name": "Zone 1"}, headers=headers)
        assert resp.status_code == 201
        resp = client.post(
            "/api/devices",
            json={"device_key": "dev-1", "name": "Door 1", "device_type": "door", "zone_key": "zone-1"},
            headers=headers,
        )
        assert resp.status_code == 201

        body = {"request_id": "req-1", "device_key": "dev-1", "command": "door.unlock", "params": {"duration_ms": 200}}
        r1 = client.post("/api/control/commands", json=body, headers=headers)
        assert r1.status_code == 200
        j1 = r1.json()
        assert j1["request_id"] == "req-1"
        assert j1["status"] == "ok"
        assert j1["attempts"] == 1

        r2 = client.post("/api/control/commands", json=body, headers=headers)
        assert r2.status_code == 200
        j2 = r2.json()
        assert j2["request_id"] == "req-1"
        assert j2["status"] == "ok"
        assert len(fake.published) == 1


def test_control_retries_and_timeouts() -> None:
    app = _make_app()
    fake = FakeMqtt()
    app.state.mqtt = fake

    fake.timeout_request_ids.add("req-timeout")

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

        r = client.post(
            "/api/control/commands",
            json={"request_id": "req-timeout", "device_key": "dev-1", "command": "door.unlock", "params": {}},
            headers=headers,
        )
        assert r.status_code == 200
        j = r.json()
        assert j["status"] == "timeout"
        assert j["attempts"] == 3
        assert len(fake.published) == 3

