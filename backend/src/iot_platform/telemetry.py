from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any


class TelemetryParseError(ValueError):
    pass


@dataclass(frozen=True, slots=True)
class TelemetryMessage:
    device_key: str
    ts_ms: int
    metrics: dict[str, float]


def _parse_device_key(topic: str) -> str:
    prefix = "iot/v1/telemetry/"
    if not topic.startswith(prefix):
        raise TelemetryParseError("invalid topic prefix")
    device_key = topic[len(prefix) :]
    if not device_key:
        raise TelemetryParseError("missing device_key in topic")
    if "/" in device_key:
        raise TelemetryParseError("invalid device_key in topic")
    return device_key


def _is_number(value: object) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def parse_telemetry_message(*, topic: str, payload: bytes, now_ms: int) -> TelemetryMessage:
    device_key = _parse_device_key(topic)

    try:
        obj = json.loads(payload.decode("utf-8"))
    except Exception as exc:
        raise TelemetryParseError("invalid json") from exc

    if not isinstance(obj, dict):
        raise TelemetryParseError("payload must be an object")

    ts = obj.get("ts")
    if ts is None:
        ts_ms = int(now_ms)
    elif _is_number(ts):
        ts_ms = int(ts)
    else:
        raise TelemetryParseError("ts must be a number (ms)")

    metrics = obj.get("metrics")
    if not isinstance(metrics, dict) or not metrics:
        raise TelemetryParseError("metrics is required")

    parsed_metrics: dict[str, float] = {}
    for k, v in metrics.items():
        if not isinstance(k, str) or not k:
            raise TelemetryParseError("metric key must be a non-empty string")
        if not _is_number(v):
            raise TelemetryParseError(f"metric {k} must be a number")
        parsed_metrics[k] = float(v)

    return TelemetryMessage(device_key=device_key, ts_ms=ts_ms, metrics=parsed_metrics)

