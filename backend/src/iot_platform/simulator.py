from __future__ import annotations

import argparse
import json
import random
import threading
import time
import urllib.error
import urllib.request
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

import paho.mqtt.client as mqtt
import structlog

from iot_platform.settings import Settings

_log = structlog.get_logger(__name__)


@dataclass(frozen=True, slots=True)
class SimDevice:
    device_key: str
    device_type: str
    name: str
    capabilities: dict[str, object] | None


def _now_ms() -> int:
    return int(datetime.now(UTC).timestamp() * 1000)


def _http_json(
    *,
    method: str,
    url: str,
    data: dict[str, object] | None = None,
    headers: dict[str, str] | None = None,
    timeout_s: int = 10,
) -> tuple[int, object | None]:
    body: bytes | None = None
    h = {"Content-Type": "application/json"}
    if headers:
        h.update(headers)
    if data is not None:
        body = json.dumps(data, separators=(",", ":"), ensure_ascii=False).encode("utf-8")

    req = urllib.request.Request(url=url, method=method, data=body, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=timeout_s) as resp:
            raw = resp.read()
            if not raw:
                return resp.status, None
            return resp.status, json.loads(raw.decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raw = exc.read()
        try:
            payload = json.loads(raw.decode("utf-8")) if raw else None
        except Exception:
            payload = raw.decode("utf-8", errors="ignore")
        return exc.code, payload


def _login(api_base: str, *, username: str, password: str) -> str:
    code, payload = _http_json(
        method="POST",
        url=f"{api_base.rstrip('/')}/api/auth/login",
        data={"username": username, "password": password},
    )
    if code != 200 or not isinstance(payload, dict) or "access_token" not in payload:
        raise RuntimeError(f"login failed: {code} {payload}")
    token = payload["access_token"]
    if not isinstance(token, str) or not token:
        raise RuntimeError("login failed: invalid token")
    return token


def _ensure_zone(api_base: str, token: str, *, zone_key: str, name: str) -> None:
    code, _ = _http_json(
        method="POST",
        url=f"{api_base.rstrip('/')}/api/zones",
        data={"zone_key": zone_key, "name": name, "description": "Simulator"},
        headers={"Authorization": f"Bearer {token}"},
    )
    if code not in {201, 409}:
        raise RuntimeError(f"create zone failed: {code}")


def _ensure_device(api_base: str, token: str, *, zone_key: str, device: SimDevice) -> None:
    code, payload = _http_json(
        method="POST",
        url=f"{api_base.rstrip('/')}/api/devices",
        data={
            "device_key": device.device_key,
            "name": device.name,
            "device_type": device.device_type,
            "zone_key": zone_key,
            "capabilities": device.capabilities,
        },
        headers={"Authorization": f"Bearer {token}"},
    )
    if code not in {201, 409}:
        raise RuntimeError(f"create device failed: {code} {payload}")


def _parse_cmd_topic(topic: str) -> str | None:
    prefix = "iot/v1/cmd/"
    if not topic.startswith(prefix):
        return None
    device_key = topic[len(prefix) :]
    if not device_key or "/" in device_key:
        return None
    return device_key


def _build_ack(
    *,
    device_key: str,
    request_id: str,
    status: str,
    detail: str | None,
) -> dict[str, object]:
    out: dict[str, object] = {
        "request_id": request_id,
        "status": status,
        "ts": _now_ms(),
    }
    if detail:
        out["detail"] = detail
    return out


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="IoT device simulator (MQTT telemetry + cmd/cmdack)")
    parser.add_argument("--api-base", default="http://127.0.0.1:8000")
    parser.add_argument("--admin-username", default=None)
    parser.add_argument("--admin-password", default=None)
    parser.add_argument("--zone-key", default="zone-1")
    parser.add_argument("--interval-seconds", type=float, default=1.0)
    parser.add_argument("--ack-delay-ms", type=int, default=0)
    parser.add_argument("--drop-ack-rate", type=float, default=0.0)
    parser.add_argument("--offline-device", action="append", default=[])

    args = parser.parse_args(argv)
    settings = Settings()

    username = args.admin_username or settings.bootstrap_admin_username
    password = args.admin_password or settings.bootstrap_admin_password
    token = _login(args.api_base, username=username, password=password)
    _ensure_zone(args.api_base, token, zone_key=args.zone_key, name="Default Zone")

    devices: list[SimDevice] = [
        SimDevice(
            device_key="dev-1",
            device_type="door",
            name="Door · A1",
            capabilities={"commands": ["door.unlock"]},
        ),
        SimDevice(
            device_key="dev-2",
            device_type="light",
            name="Light · B1",
            capabilities={"commands": ["light.set"]},
        ),
        SimDevice(
            device_key="dev-3",
            device_type="sensor",
            name="Sensor · C1",
            capabilities={"metrics": ["temperature_c", "humidity_pct"]},
        ),
    ]

    for d in devices:
        _ensure_device(args.api_base, token, zone_key=args.zone_key, device=d)

    offline: set[str] = set(args.offline_device or [])

    client = mqtt.Client(client_id=f"sim-{uuid.uuid4().hex[:10]}")
    if settings.mqtt_username:
        client.username_pw_set(settings.mqtt_username, settings.mqtt_password or None)

    seen: dict[tuple[str, str], dict[str, object]] = {}

    def publish_ack(device_key: str, ack: dict[str, object]) -> None:
        topic = f"iot/v1/cmdack/{device_key}"
        body = json.dumps(ack, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
        client.publish(topic, body, qos=1)

    def on_message(_client: mqtt.Client, _userdata: object, msg: mqtt.MQTTMessage) -> None:
        device_key = _parse_cmd_topic(msg.topic or "")
        if device_key is None:
            return

        try:
            obj = json.loads((msg.payload or b"").decode("utf-8"))
        except Exception:
            return
        if not isinstance(obj, dict):
            return

        request_id = obj.get("request_id")
        command = obj.get("command")
        params = obj.get("params")

        if not isinstance(request_id, str) or not request_id:
            return
        if not isinstance(command, str) or not command:
            return
        if params is None:
            params = {}
        if not isinstance(params, dict):
            params = {}

        key = (device_key, request_id)
        if key in seen:
            ack = seen[key]
        else:
            if command == "door.unlock":
                ack = _build_ack(device_key=device_key, request_id=request_id, status="ok", detail=None)
            elif command == "light.set":
                on = params.get("on")
                if not isinstance(on, bool):
                    ack = _build_ack(
                        device_key=device_key,
                        request_id=request_id,
                        status="error",
                        detail="missing params.on (bool)",
                    )
                else:
                    ack = _build_ack(device_key=device_key, request_id=request_id, status="ok", detail=None)
            else:
                ack = _build_ack(
                    device_key=device_key,
                    request_id=request_id,
                    status="error",
                    detail=f"unknown command: {command}",
                )
            seen[key] = ack

        if args.drop_ack_rate > 0 and random.random() < args.drop_ack_rate:
            return

        if args.ack_delay_ms > 0:
            threading.Timer(args.ack_delay_ms / 1000, publish_ack, args=(device_key, ack)).start()
        else:
            publish_ack(device_key, ack)

    client.on_message = on_message

    _log.info(
        "sim.start",
        api_base=args.api_base,
        mqtt_host=settings.mqtt_host,
        mqtt_port=settings.mqtt_port,
        devices=[d.device_key for d in devices],
        offline=list(offline),
        interval_seconds=args.interval_seconds,
        drop_ack_rate=args.drop_ack_rate,
        ack_delay_ms=args.ack_delay_ms,
    )

    client.connect(settings.mqtt_host, settings.mqtt_port, keepalive=30)
    client.subscribe("iot/v1/cmd/+")
    client.loop_start()

    light_brightness = 60

    try:
        while True:
            now = _now_ms()
            for d in devices:
                if d.device_key in offline:
                    continue

                if d.device_type == "sensor":
                    temperature = 22.0 + random.random() * 3.0
                    humidity = 40.0 + random.random() * 15.0
                    metrics = {"temperature_c": round(temperature, 2), "humidity_pct": round(humidity, 2)}
                elif d.device_type == "light":
                    light_brightness = max(0, min(100, light_brightness + random.choice([-3, -1, 0, 1, 3])))
                    metrics = {"brightness_pct": float(light_brightness), "power_w": float(2.0 + light_brightness / 50)}
                else:
                    metrics = {"heartbeat": 1.0}

                topic = f"iot/v1/telemetry/{d.device_key}"
                payload = json.dumps({"ts": now, "metrics": metrics}, separators=(",", ":"), ensure_ascii=False).encode(
                    "utf-8"
                )
                client.publish(topic, payload, qos=0)

            time.sleep(max(0.2, float(args.interval_seconds)))
    except KeyboardInterrupt:
        _log.info("sim.stop")
        return 0
    finally:
        try:
            client.loop_stop()
        finally:
            try:
                client.disconnect()
            except Exception:
                pass


if __name__ == "__main__":
    raise SystemExit(main())
