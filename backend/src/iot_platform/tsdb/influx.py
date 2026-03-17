from __future__ import annotations

from influxdb_client import InfluxDBClient


class InfluxService:
    def __init__(self, *, url: str, token: str, org: str, bucket: str) -> None:
        self.url = url
        self.org = org
        self.bucket = bucket
        self._client = InfluxDBClient(url=url, token=token, org=org)

    def health(self) -> bool:
        try:
            health = self._client.health()
        except Exception:
            return False

        status = getattr(health, "status", None)
        return isinstance(status, str) and status.lower() == "pass"

    def close(self) -> None:
        self._client.close()

