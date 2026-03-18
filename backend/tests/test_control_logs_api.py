import os

from fastapi.testclient import TestClient

from iot_platform.main import create_app
from iot_platform.mqtt import CmdAck


def _is_utc_time(value: str | None) -> bool:
    return isinstance(value, str) and (value.endswith("Z") or value.endswith("+00:00"))


class FakeMqtt:
    def __init__(self) -> None:
        self.published: list[tuple[str, dict[str, object]]] = []
        self.acks: dict[str, CmdAck] = {}

    def publish_cmd(self, *, device_key: str, payload: dict[str, object]) -> None:
        self.published.append((device_key, payload))

    async def wait_for_ack(self, *, request_id: str, timeout_ms: int) -> CmdAck:
        return self.acks[request_id]


def test_list_control_logs() -> None:
    os.environ["DATABASE_URL"] = "sqlite://"
    os.environ["DB_AUTO_CREATE"] = "true"
    os.environ["JWT_SECRET"] = "test_secret_32_bytes_long________"
    os.environ["BOOTSTRAP_ADMIN_USERNAME"] = "admin"
    os.environ["BOOTSTRAP_ADMIN_PASSWORD"] = "admin_password"
    os.environ["CONTROL_ACK_TIMEOUT_MS"] = "1"
    os.environ["CONTROL_MAX_ATTEMPTS"] = "1"

    app = create_app()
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
            json={"request_id": "req-1", "device_key": "dev-1", "command": "door.unlock", "params": {}},
            headers=headers,
        )
        assert resp.status_code == 200

        resp = client.get("/api/control-logs?limit=20&offset=0", headers=headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] >= 1
        row = next(x for x in body["items"] if x["request_id"] == "req-1")
        assert _is_utc_time(row["created_at"])
        assert _is_utc_time(row["updated_at"])
