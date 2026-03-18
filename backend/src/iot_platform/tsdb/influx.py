from __future__ import annotations

from datetime import UTC, datetime
from typing import Callable, TypeVar

from influxdb_client import InfluxDBClient, Point, WritePrecision
from influxdb_client.client.write_api import SYNCHRONOUS

ResultT = TypeVar("ResultT")


class InfluxService:
    def __init__(self, *, url: str, token: str, org: str, bucket: str) -> None:
        self.url = url
        self.org = org
        self.bucket = bucket
        self._token = token

    def _with_client(self, fn: Callable[[InfluxDBClient], ResultT]) -> ResultT:
        client = InfluxDBClient(url=self.url, token=self._token, org=self.org)
        try:
            return fn(client)
        finally:
            client.close()

    def health(self) -> bool:
        try:
            health = self._with_client(lambda client: client.health())
        except Exception:
            return False

        status = getattr(health, "status", None)
        return isinstance(status, str) and status.lower() == "pass"

    def _build_point(self, *, device_key: str, ts_ms: int, metrics: dict[str, float]) -> Point:
        point = Point("telemetry").tag("device_key", device_key)
        for k, v in metrics.items():
            point.field(k, float(v))
        point.time(ts_ms, WritePrecision.MS)
        return point

    def _write_point(self, point: Point) -> None:
        def run(client: InfluxDBClient) -> None:
            write_api = client.write_api(write_options=SYNCHRONOUS)
            write_api.write(
                bucket=self.bucket,
                org=self.org,
                record=point,
                write_precision=WritePrecision.MS,
            )

        self._with_client(run)

    def write_telemetry(self, *, device_key: str, ts_ms: int, metrics: dict[str, float]) -> None:
        point = self._build_point(device_key=device_key, ts_ms=ts_ms, metrics=metrics)
        try:
            self._write_point(point)
        except Exception:
            retry_point = self._build_point(device_key=device_key, ts_ms=ts_ms, metrics=metrics)
            self._write_point(retry_point)

    def query_latest(
        self,
        *,
        device_key: str,
        metric: str,
        lookback_seconds: int = 24 * 60 * 60,
    ) -> tuple[int, float] | None:
        start = f"-{int(lookback_seconds)}s"
        flux = f"""
from(bucket: "{self.bucket}")
  |> range(start: {start})
  |> filter(fn: (r) => r._measurement == "telemetry")
  |> filter(fn: (r) => r.device_key == "{device_key}")
  |> filter(fn: (r) => r._field == "{metric}")
  |> last()
"""

        try:
            tables = self._with_client(lambda client: client.query_api().query(query=flux, org=self.org))
        except Exception:
            return None

        for table in tables:
            for record in getattr(table, "records", []) or []:
                ts = record.get_time()
                value = record.get_value()
                if ts is None or value is None:
                    continue
                if not isinstance(value, (int, float)) or isinstance(value, bool):
                    continue
                ts_ms = int(ts.replace(tzinfo=UTC).timestamp() * 1000) if ts.tzinfo is None else int(ts.timestamp() * 1000)
                return (ts_ms, float(value))
        return None

    def query_series(
        self,
        *,
        device_key: str,
        metric: str,
        start_ms: int,
        end_ms: int,
        window_seconds: int | None = None,
        agg: str = "mean",
    ) -> list[tuple[int, float]]:
        start_dt = datetime.fromtimestamp(start_ms / 1000, tz=UTC)
        end_dt = datetime.fromtimestamp(end_ms / 1000, tz=UTC)
        start = start_dt.isoformat().replace("+00:00", "Z")
        end = end_dt.isoformat().replace("+00:00", "Z")

        flux = f"""
from(bucket: "{self.bucket}")
  |> range(start: time(v: "{start}"), stop: time(v: "{end}"))
  |> filter(fn: (r) => r._measurement == "telemetry")
  |> filter(fn: (r) => r.device_key == "{device_key}")
  |> filter(fn: (r) => r._field == "{metric}")
"""
        if window_seconds and window_seconds > 0:
            flux += f'  |> aggregateWindow(every: {int(window_seconds)}s, fn: {agg}, createEmpty: false)\n'

        try:
            tables = self._with_client(lambda client: client.query_api().query(query=flux, org=self.org))
        except Exception:
            return []

        out: list[tuple[int, float]] = []
        for table in tables:
            for record in getattr(table, "records", []) or []:
                ts = record.get_time()
                value = record.get_value()
                if ts is None or value is None:
                    continue
                if not isinstance(value, (int, float)) or isinstance(value, bool):
                    continue
                ts_ms = int(ts.replace(tzinfo=UTC).timestamp() * 1000) if ts.tzinfo is None else int(ts.timestamp() * 1000)
                out.append((ts_ms, float(value)))
        return out

    def close(self) -> None:
        return None
