import os

from fastapi.testclient import TestClient

from iot_platform.main import create_app


def test_telemetry_api_without_influx_returns_empty() -> None:
    os.environ["DATABASE_URL"] = "sqlite://"
    os.environ["DB_AUTO_CREATE"] = "true"
    os.environ["JWT_SECRET"] = "test_secret_32_bytes_long________"
    os.environ["BOOTSTRAP_ADMIN_USERNAME"] = "admin"
    os.environ["BOOTSTRAP_ADMIN_PASSWORD"] = "admin_password"
    os.environ.pop("INFLUX_URL", None)
    os.environ.pop("INFLUX_TOKEN", None)

    app = create_app()

    with TestClient(app) as client:
        login = client.post("/api/auth/login", json={"username": "admin", "password": "admin_password"})
        assert login.status_code == 200
        token = login.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        latest = client.get("/api/telemetry/dev-1/latest?metric=temperature_c", headers=headers)
        assert latest.status_code == 200
        body = latest.json()
        assert body["device_key"] == "dev-1"
        assert body["metric"] == "temperature_c"
        assert body["value"] is None

        series = client.get("/api/telemetry/dev-1/series?metric=temperature_c&range_seconds=3600", headers=headers)
        assert series.status_code == 200
        body = series.json()
        assert body["device_key"] == "dev-1"
        assert body["metric"] == "temperature_c"
        assert body["points"] == []

