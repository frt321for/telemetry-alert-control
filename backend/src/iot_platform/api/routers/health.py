from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlmodel import Session

from iot_platform.api.deps import get_influx, get_session
from iot_platform.auth.deps import get_current_user
from iot_platform.auth.models import AuthUser
from iot_platform.tsdb.influx import InfluxService

router = APIRouter(prefix="/api/health", tags=["health"])


@router.get("/deps")
def deps_health(
    _user: AuthUser = Depends(get_current_user),
    session: Session = Depends(get_session),
    influx: InfluxService | None = Depends(get_influx),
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

    return {
        "postgres": {"ok": db_ok},
        "influx": {"configured": influx_configured, "ok": influx_ok},
    }

