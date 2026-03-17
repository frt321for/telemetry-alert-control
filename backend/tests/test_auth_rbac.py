import os

from fastapi.testclient import TestClient
from sqlmodel import Session, select

from iot_platform.auth.password import hash_password
from iot_platform.main import create_app
from iot_platform.models import Role, User


def test_auth_and_rbac() -> None:
    os.environ["DATABASE_URL"] = "sqlite://"
    os.environ["DB_AUTO_CREATE"] = "true"
    os.environ["JWT_SECRET"] = "test_secret_32_bytes_long________"
    os.environ["JWT_EXPIRES_MINUTES"] = "60"
    os.environ["BOOTSTRAP_ADMIN_USERNAME"] = "admin"
    os.environ["BOOTSTRAP_ADMIN_PASSWORD"] = "admin_password"

    app = create_app()

    with TestClient(app) as client:
        # 未登录访问受保护接口
        resp = client.get("/api/auth/me")
        assert resp.status_code == 401

        # 写入 viewer/operator 用户用于 RBAC 验证
        engine = app.state.engine
        with Session(engine) as session:
            viewer_role = session.exec(select(Role).where(Role.name == "viewer")).one()
            operator_role = session.exec(select(Role).where(Role.name == "operator")).one()
            assert viewer_role.id is not None
            assert operator_role.id is not None

            session.add(
                User(
                    username="viewer1",
                    password_hash=hash_password("viewer_pass"),
                    role_id=viewer_role.id,
                )
            )
            session.add(
                User(
                    username="operator1",
                    password_hash=hash_password("operator_pass"),
                    role_id=operator_role.id,
                )
            )
            session.commit()

        # viewer 登录后不能下发控制
        login_viewer = client.post(
            "/api/auth/login",
            json={"username": "viewer1", "password": "viewer_pass"},
        )
        assert login_viewer.status_code == 200
        viewer_token = login_viewer.json()["access_token"]

        resp = client.post(
            "/api/control/test",
            headers={"Authorization": f"Bearer {viewer_token}"},
        )
        assert resp.status_code == 403

        # operator 可以下发控制
        login_operator = client.post(
            "/api/auth/login",
            json={"username": "operator1", "password": "operator_pass"},
        )
        assert login_operator.status_code == 200
        operator_token = login_operator.json()["access_token"]

        resp = client.post(
            "/api/control/test",
            headers={"Authorization": f"Bearer {operator_token}"},
        )
        assert resp.status_code == 200
        assert resp.json()["ok"] is True
