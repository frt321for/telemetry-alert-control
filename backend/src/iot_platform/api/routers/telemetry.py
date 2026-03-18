from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from iot_platform.api.deps import get_influx
from iot_platform.auth.deps import get_current_user
from iot_platform.auth.models import AuthUser
from iot_platform.tsdb.influx import InfluxService

router = APIRouter(prefix="/api/telemetry", tags=["telemetry"])


class TelemetryLatestResponse(BaseModel):
    device_key: str
    metric: str
    ts_ms: int | None = None
    value: float | None = None


class TelemetryPoint(BaseModel):
    ts_ms: int
    value: float


class TelemetrySeriesResponse(BaseModel):
    device_key: str
    metric: str
    points: list[TelemetryPoint]


def _utcnow_ms() -> int:
    return int(datetime.now(UTC).timestamp() * 1000)


def _validate_metric(metric: str) -> None:
    if not metric or len(metric) > 64:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="invalid metric")
    allowed = set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_")
    if any(ch not in allowed for ch in metric):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="invalid metric")


def _validate_device_key(device_key: str) -> None:
    if not device_key or len(device_key) > 64:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="invalid device_key")
    allowed = set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-")
    if any(ch not in allowed for ch in device_key):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="invalid device_key")


@router.get("/{device_key}/latest")
def get_latest(
    device_key: str,
    metric: str = Query(min_length=1, max_length=64),
    _user: AuthUser = Depends(get_current_user),
    influx: InfluxService | None = Depends(get_influx),
) -> TelemetryLatestResponse:
    _validate_device_key(device_key)
    _validate_metric(metric)

    if influx is None:
        return TelemetryLatestResponse(device_key=device_key, metric=metric, ts_ms=None, value=None)

    latest = influx.query_latest(device_key=device_key, metric=metric)
    if latest is None:
        return TelemetryLatestResponse(device_key=device_key, metric=metric, ts_ms=None, value=None)

    ts_ms, value = latest
    return TelemetryLatestResponse(device_key=device_key, metric=metric, ts_ms=ts_ms, value=value)


@router.get("/{device_key}/series")
def get_series(
    device_key: str,
    metric: str = Query(min_length=1, max_length=64),
    range_seconds: int = Query(default=3600, ge=1, le=7 * 24 * 60 * 60),
    window_seconds: int | None = Query(default=None, ge=1, le=60 * 60),
    agg: str = Query(default="mean"),
    _user: AuthUser = Depends(get_current_user),
    influx: InfluxService | None = Depends(get_influx),
) -> TelemetrySeriesResponse:
    _validate_device_key(device_key)
    _validate_metric(metric)

    if influx is None:
        return TelemetrySeriesResponse(device_key=device_key, metric=metric, points=[])

    end_ms = _utcnow_ms()
    start_ms = end_ms - int(range_seconds) * 1000

    points = influx.query_series(
        device_key=device_key,
        metric=metric,
        start_ms=start_ms,
        end_ms=end_ms,
        window_seconds=window_seconds,
        agg=agg,
    )
    return TelemetrySeriesResponse(
        device_key=device_key,
        metric=metric,
        points=[TelemetryPoint(ts_ms=ts, value=value) for ts, value in points],
    )

