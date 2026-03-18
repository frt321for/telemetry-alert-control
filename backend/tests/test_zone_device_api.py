import os
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from sqlmodel import Session, select

from iot_platform.auth.password import hash_password
from iot_platform.main import create_app
from iot_platform.models import Device, Role, User


def _is_utc_time(value: str | None) -> bool:
    return isinstance(value, str) and (value.endswith("Z") or value.endswith("+00:00"))


def test_zone_and_device_crud() -> None:
    os.environ["DATABASE_URL"] = "sqlite://"
    os.environ["DB_AUTO_CREATE"] = "true"
    os.environ["JWT_SECRET"] = "test_secret_32_bytes_long________"
    os.environ["BOOTSTRAP_ADMIN_USERNAME"] = "admin"
    os.environ["BOOTSTRAP_ADMIN_PASSWORD"] = "admin_password"

    app = create_app()

    with TestClient(app) as client:
        # admin 登录
        login = client.post(
            "/api/auth/login",
            json={"username": "admin", "password": "admin_password"},
        )
        assert login.status_code == 200
        token = login.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # 创建 Zone
        resp = client.post(
            "/api/zones",
            json={"zone_key": "zone-1", "name": "Zone 1", "description": "Test"},
            headers=headers,
        )
        assert resp.status_code == 201

        # Zone 列表
        resp = client.get("/api/zones", headers=headers)
        assert resp.status_code == 200
        assert any(z["zone_key"] == "zone-1" for z in resp.json())

        # 创建设备
        resp = client.post(
            "/api/devices",
            json={
                "device_key": "dev-1",
                "name": "Door 1",
                "device_type": "door",
                "zone_key": "zone-1",
                "capabilities": {"commands": ["door.unlock"]},
            },
            headers=headers,
        )
        assert resp.status_code == 201
        assert resp.json()["device_key"] == "dev-1"

        # 设备详情
        resp = client.get("/api/devices/dev-1", headers=headers)
        assert resp.status_code == 200
        assert resp.json()["zone_key"] == "zone-1"

        # touch 后应为 online
        resp = client.post("/api/devices/dev-1/touch", headers=headers)
        assert resp.status_code == 200
        assert resp.json()["status"] == "online"
        assert _is_utc_time(resp.json()["last_seen_at"])

        # 人为将 last_seen_at 调成很久以前，再次读取应推断为 offline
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
        assert _is_utc_time(resp.json()["last_seen_at"])

        # 设备列表（过滤 + 分页）
        resp = client.get("/api/devices?zone_key=zone-1&limit=10&offset=0", headers=headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] >= 1
        assert any(d["device_key"] == "dev-1" for d in body["items"])

        # viewer 无权创建 Zone
        with Session(engine) as session:
            viewer_role = session.exec(select(Role).where(Role.name == "viewer")).one()
            assert viewer_role.id is not None
            session.add(
                User(
                    username="viewer1",
                    password_hash=hash_password("viewer_pass"),
                    role_id=viewer_role.id,
                )
            )
            session.commit()

        viewer_login = client.post(
            "/api/auth/login",
            json={"username": "viewer1", "password": "viewer_pass"},
        )
        assert viewer_login.status_code == 200
        viewer_token = viewer_login.json()["access_token"]
        viewer_headers = {"Authorization": f"Bearer {viewer_token}"}

        resp = client.post(
            "/api/zones",
            json={"zone_key": "zone-2", "name": "Zone 2"},
            headers=viewer_headers,
        )
        assert resp.status_code == 403
