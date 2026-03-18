import os
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from sqlmodel import Session, select

from iot_platform.main import create_app
from iot_platform.models import Device


def _is_utc_time(value: str | None) -> bool:
    return isinstance(value, str) and (value.endswith("Z") or value.endswith("+00:00"))


def test_device_offline_alert_lifecycle() -> None:
    os.environ["DATABASE_URL"] = "sqlite://"
    os.environ["DB_AUTO_CREATE"] = "true"
    os.environ["JWT_SECRET"] = "test_secret_32_bytes_long________"
    os.environ["BOOTSTRAP_ADMIN_USERNAME"] = "admin"
    os.environ["BOOTSTRAP_ADMIN_PASSWORD"] = "admin_password"
    os.environ["DEVICE_OFFLINE_AFTER_SECONDS"] = "10"

    app = create_app()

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

        # force device to be "online but stale", then GET should infer offline and create alert
        engine = app.state.engine
        with Session(engine) as session:
            device = session.exec(select(Device).where(Device.device_key == "dev-1")).one()
            device.last_seen_at = datetime.now(UTC).replace(tzinfo=None) - timedelta(seconds=999)
            device.status = "online"
            session.add(device)
            session.commit()

        resp = client.get("/api/devices/dev-1", headers=headers)
        assert resp.status_code == 200
        assert resp.json()["status"] == "offline"

        resp = client.get("/api/alerts?status=open&limit=20&offset=0", headers=headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] >= 1
        alert = next(x for x in body["items"] if x["alert_type"] == "device.offline")
        assert alert["device_key"] == "dev-1"
        assert _is_utc_time(alert["created_at"])
        alert_id = alert["id"]

        resp = client.post(f"/api/alerts/{alert_id}/ack", headers=headers)
        assert resp.status_code == 200
        assert resp.json()["status"] == "acked"
        assert _is_utc_time(resp.json()["acked_at"])

        resp = client.post(f"/api/alerts/{alert_id}/resolve", headers=headers)
        assert resp.status_code == 200
        assert resp.json()["status"] == "resolved"
        assert _is_utc_time(resp.json()["resolved_at"])
