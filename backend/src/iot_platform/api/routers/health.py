from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlmodel import Session

from iot_platform.api.deps import get_influx, get_mqtt, get_session
from iot_platform.auth.deps import get_current_user
from iot_platform.auth.models import AuthUser
from iot_platform.mqtt import MqttService
from iot_platform.tsdb.influx import InfluxService

router = APIRouter(prefix="/api/health", tags=["health"])


@router.get("/deps")
def deps_health(
    _user: AuthUser = Depends(get_current_user),
    session: Session = Depends(get_session),
    influx: InfluxService | None = Depends(get_influx),
    mqtt: MqttService | None = Depends(get_mqtt),
) -> dict[str, object]:
    db_ok = True
    try:
        session.exec(text("SELECT 1"))
    except Exception:
        db_ok = False

    influx_configured = influx is not None
    influx_ok: bool | None = None
    if influx is not None:
        influx_ok = influx.health()

    mqtt_enabled = mqtt is not None
    mqtt_connected: bool | None = None
    mqtt_started: bool | None = None
    mqtt_host: str | None = None
    mqtt_port: int | None = None
    if mqtt is not None:
        mqtt_connected = mqtt.connected
        mqtt_started = mqtt.started
        mqtt_host = mqtt.host
        mqtt_port = mqtt.port

    return {
        "postgres": {"ok": db_ok},
        "influx": {"configured": influx_configured, "ok": influx_ok},
        "mqtt": {
            "enabled": mqtt_enabled,
            "started": mqtt_started,
            "connected": mqtt_connected,
            "host": mqtt_host,
            "port": mqtt_port,
        },
    }
