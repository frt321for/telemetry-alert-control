from __future__ import annotations

import re
from datetime import UTC, datetime
from types import SimpleNamespace
from typing import Any

import pytest

import iot_platform.tsdb.influx as influx_mod


class FakeQueryApi:
    def query(self, query: str, org: str) -> list[object]:
        return []


class FakeClient:
    def __init__(self, write_behavior) -> None:
        self._write_behavior = write_behavior
        self.closed = False

    def write_api(self, write_options: object | None = None) -> SimpleNamespace:
        return SimpleNamespace(write=self._write_behavior)

    def query_api(self) -> FakeQueryApi:
        return FakeQueryApi()

    def health(self) -> SimpleNamespace:
        return SimpleNamespace(status="pass")

    def close(self) -> None:
        self.closed = True


class FakeRecord:
    def __init__(self, ts_ms: int, value: float) -> None:
        self._time = datetime.fromtimestamp(ts_ms / 1000, tz=UTC)
        self._value = value

    def get_time(self) -> datetime:
        return self._time

    def get_value(self) -> float:
        return self._value


class FakeTable:
    def __init__(self, records: list[FakeRecord]) -> None:
        self.records = records


class SilentStaleClient:
    def __init__(self, store: list[dict[str, Any]]) -> None:
        self._store = store
        self._used_for_write = False
        self.closed = False

    def write_api(self, write_options: object | None = None) -> SimpleNamespace:
        return SimpleNamespace(write=self._write)

    def query_api(self) -> SimpleNamespace:
        return SimpleNamespace(query=self._query)

    def health(self) -> SimpleNamespace:
        return SimpleNamespace(status="pass")

    def close(self) -> None:
        self.closed = True

    def _write(self, **kwargs: Any) -> None:
        if self._used_for_write:
            return
        self._used_for_write = True
        point = kwargs["record"]
        line = point.to_line_protocol()
        match = re.search(r"device_key=([^ ,]+) ([^=]+)=([0-9.]+) (\d+)$", line)
        assert match is not None, line
        device_key, field, value, raw_ts = match.groups()
        ts_value = int(raw_ts)
        ts_ms = ts_value if len(raw_ts) <= 13 else int(ts_value / 1_000_000)
        self._store.append(
            {
                "device_key": device_key,
                "field": field,
                "value": float(value),
                "ts_ms": ts_ms,
            }
        )

    def _query(self, query: str, org: str) -> list[FakeTable]:
        device_match = re.search(r'r\.device_key == "([^"]+)"', query)
        field_match = re.search(r'r\._field == "([^"]+)"', query)
        assert device_match is not None
        assert field_match is not None
        device_key = device_match.group(1)
        field = field_match.group(1)
        matches = [item for item in self._store if item["device_key"] == device_key and item["field"] == field]
        if not matches:
            return []
        latest = matches[-1]
        return [FakeTable([FakeRecord(ts_ms=latest["ts_ms"], value=latest["value"])])]


def test_write_telemetry_retries_with_new_client_after_write_failure(monkeypatch: pytest.MonkeyPatch) -> None:
    writes: list[dict[str, Any]] = []
    clients: list[FakeClient] = []

    def failing_write(**_: Any) -> None:
        raise RuntimeError("write failed")

    def success_write(**kwargs: Any) -> None:
        writes.append(kwargs)

    behaviors = [failing_write, success_write]

    def fake_client_factory(*, url: str, token: str, org: str) -> FakeClient:
        assert url == "http://influx.local"
        assert token == "token"
        assert org == "iot"
        client = FakeClient(behaviors.pop(0))
        clients.append(client)
        return client

    monkeypatch.setattr(influx_mod, "InfluxDBClient", fake_client_factory)

    service = influx_mod.InfluxService(
        url="http://influx.local",
        token="token",
        org="iot",
        bucket="telemetry",
    )

    service.write_telemetry(device_key="dev-1", ts_ms=123, metrics={"temperature_c": 25.5})

    assert len(writes) == 1
    assert writes[0]["bucket"] == "telemetry"
    assert len(clients) == 2
    assert clients[0].closed is True
    assert clients[1].closed is True


def test_write_telemetry_uses_fresh_client_when_old_client_silently_stales(monkeypatch: pytest.MonkeyPatch) -> None:
    store: list[dict[str, Any]] = []
    clients: list[SilentStaleClient] = []

    def fake_client_factory(*, url: str, token: str, org: str) -> SilentStaleClient:
        assert url == "http://influx.local"
        assert token == "token"
        assert org == "iot"
        client = SilentStaleClient(store)
        clients.append(client)
        return client

    monkeypatch.setattr(influx_mod, "InfluxDBClient", fake_client_factory)

    service = influx_mod.InfluxService(
        url="http://influx.local",
        token="token",
        org="iot",
        bucket="telemetry",
    )

    service.write_telemetry(device_key="dev-1", ts_ms=1_000, metrics={"temperature_c": 20.0})
    service.write_telemetry(device_key="dev-1", ts_ms=2_000, metrics={"temperature_c": 21.0})

    latest = service.query_latest(device_key="dev-1", metric="temperature_c")

    assert latest == (2_000, 21.0)
    assert len(clients) >= 3
