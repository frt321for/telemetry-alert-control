import os

from fastapi.testclient import TestClient
from sqlmodel import Session, select

from iot_platform.auth.password import hash_password
from iot_platform.main import create_app
from iot_platform.models import Role, User


def _is_utc_time(value: str | None) -> bool:
    return isinstance(value, str) and (value.endswith("Z") or value.endswith("+00:00"))


def test_users_api_admin_only() -> None:
    os.environ["DATABASE_URL"] = "sqlite://"
    os.environ["DB_AUTO_CREATE"] = "true"
    os.environ["JWT_SECRET"] = "test_secret_32_bytes_long________"
    os.environ["BOOTSTRAP_ADMIN_USERNAME"] = "admin"
    os.environ["BOOTSTRAP_ADMIN_PASSWORD"] = "admin_password"

    app = create_app()

    with TestClient(app) as client:
        admin_login = client.post(
            "/api/auth/login",
            json={"username": "admin", "password": "admin_password"},
        )
        assert admin_login.status_code == 200
        admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

        engine = app.state.engine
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

        resp = client.get("/api/users", headers=admin_headers)
        assert resp.status_code == 200
        body = resp.json()
        assert any(row["username"] == "admin" and row["role"] == "admin" for row in body)
        viewer_row = next(row for row in body if row["username"] == "viewer1")
        assert viewer_row["role"] == "viewer"
        assert viewer_row["is_active"] is True
        assert _is_utc_time(viewer_row["created_at"])

        viewer_login = client.post(
            "/api/auth/login",
            json={"username": "viewer1", "password": "viewer_pass"},
        )
        assert viewer_login.status_code == 200
        viewer_headers = {"Authorization": f"Bearer {viewer_login.json()['access_token']}"}

        resp = client.get("/api/users", headers=viewer_headers)
        assert resp.status_code == 403
