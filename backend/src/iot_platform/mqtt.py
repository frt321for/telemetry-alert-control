from __future__ import annotations

import asyncio
import json
import threading
from queue import Empty, Full, Queue
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

import paho.mqtt.client as mqtt
import structlog
from sqlalchemy.engine import Engine
from sqlmodel import Session, select

from iot_platform.models import Device
from iot_platform.settings import Settings
from iot_platform.telemetry import TelemetryParseError, parse_telemetry_message
from iot_platform.tsdb.influx import InfluxService

_log = structlog.get_logger(__name__)


@dataclass(frozen=True, slots=True)
class CmdAck:
    device_key: str
    request_id: str
    status: str
    detail: str | None
    ts_ms: int
    raw: dict[str, Any]


class MqttService:
    def __init__(
        self,
        *,
        settings: Settings,
        engine: Engine,
        influx: InfluxService | None,
    ) -> None:
        self._settings = settings
        self._engine = engine
        self._influx = influx
        self._started = False
        self._connected = False

        self._client = mqtt.Client()
        if settings.mqtt_username:
            self._client.username_pw_set(
                username=settings.mqtt_username,
                password=settings.mqtt_password or None,
            )

        self._client.on_connect = self._on_connect
        self._client.on_disconnect = self._on_disconnect
        self._client.on_message = self._on_message

        self._pending_lock = threading.Lock()
        self._pending: dict[str, tuple[asyncio.AbstractEventLoop, asyncio.Future[CmdAck]]] = {}

        self._telemetry_queue: Queue[TelemetryMessage] = Queue(maxsize=2000)
        self._telemetry_stop = threading.Event()
        self._telemetry_thread: threading.Thread | None = None

    @property
    def host(self) -> str:
        return self._settings.mqtt_host

    @property
    def port(self) -> int:
        return self._settings.mqtt_port

    @property
    def started(self) -> bool:
        return self._started

    @property
    def connected(self) -> bool:
        return self._connected

    def start(self) -> None:
        _log.info("mqtt.start", host=self.host, port=self.port)

        if self._telemetry_thread is None or not self._telemetry_thread.is_alive():
            self._telemetry_stop.clear()
            self._telemetry_thread = threading.Thread(
                target=self._telemetry_worker,
                name="mqtt-telemetry-worker",
                daemon=True,
            )
            self._telemetry_thread.start()

        self._client.connect(self.host, self.port, keepalive=30)
        self._client.loop_start()
        self._started = True

    def stop(self) -> None:
        _log.info("mqtt.stop")
        self._telemetry_stop.set()
        self._started = False
        self._connected = False
        try:
            self._client.loop_stop()
        finally:
            try:
                self._client.disconnect()
            except Exception:
                pass

        thread = self._telemetry_thread
        if thread is not None and thread.is_alive():
            thread.join(timeout=3)

    def publish_cmd(self, *, device_key: str, payload: dict[str, Any]) -> None:
        topic = f"iot/v1/cmd/{device_key}"
        body = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
        self._client.publish(topic, body, qos=1)

    async def wait_for_ack(self, *, request_id: str, timeout_ms: int) -> CmdAck:
        loop = asyncio.get_running_loop()
        future: asyncio.Future[CmdAck] = loop.create_future()
        with self._pending_lock:
            self._pending[request_id] = (loop, future)
        try:
            return await asyncio.wait_for(future, timeout=timeout_ms / 1000)
        finally:
            with self._pending_lock:
                self._pending.pop(request_id, None)

    def _on_connect(self, client: mqtt.Client, _userdata: object, _flags: dict[str, Any], rc: int) -> None:
        _log.info("mqtt.connected", rc=rc)
        self._connected = rc == 0
        client.subscribe("iot/v1/telemetry/+")
        client.subscribe("iot/v1/cmdack/+")

    def _on_disconnect(self, _client: mqtt.Client, _userdata: object, rc: int) -> None:
        self._connected = False
        _log.warn("mqtt.disconnected", rc=rc)

    def _on_message(self, _client: mqtt.Client, _userdata: object, msg: mqtt.MQTTMessage) -> None:
        topic = msg.topic or ""
        payload = msg.payload or b""
        if topic.startswith("iot/v1/telemetry/"):
            self._handle_telemetry(topic, payload)
            return
        if topic.startswith("iot/v1/cmdack/"):
            self._handle_cmdack(topic, payload)
            return

    def _handle_telemetry(self, topic: str, payload: bytes) -> None:
        now_ms = int(datetime.now(UTC).timestamp() * 1000)
        try:
            parsed = parse_telemetry_message(topic=topic, payload=payload, now_ms=now_ms)
        except TelemetryParseError as exc:
            _log.warn("mqtt.telemetry.drop", reason=str(exc), topic=topic)
            return

        try:
            self._telemetry_queue.put_nowait(parsed)
        except Full:
            _log.warn(
                "mqtt.telemetry.drop",
                reason="queue_full",
                device_key=parsed.device_key,
            )

    def _telemetry_worker(self) -> None:
        while not self._telemetry_stop.is_set() or not self._telemetry_queue.empty():
            try:
                msg = self._telemetry_queue.get(timeout=0.2)
            except Empty:
                continue

            try:
                if self._influx is not None:
                    try:
                        self._influx.write_telemetry(
                            device_key=msg.device_key,
                            ts_ms=msg.ts_ms,
                            metrics=msg.metrics,
                        )
                    except Exception:
                        _log.exception("influx.write_failed", device_key=msg.device_key)

                try:
                    with Session(self._engine) as session:
                        device = session.exec(
                            select(Device).where(Device.device_key == msg.device_key)
                        ).first()
                        if device is None:
                            continue
                        device.last_seen_at = datetime.now(UTC).replace(tzinfo=None)
                        device.status = "online"
                        session.add(device)
                        session.commit()
                except Exception:
                    _log.exception("device.last_seen_update_failed", device_key=msg.device_key)
            finally:
                self._telemetry_queue.task_done()

    def _handle_cmdack(self, topic: str, payload: bytes) -> None:
        device_key = topic.removeprefix("iot/v1/cmdack/")
        try:
            obj = json.loads(payload.decode("utf-8"))
        except Exception:
            _log.warn("mqtt.cmdack.drop", reason="invalid_json", topic=topic)
            return
        if not isinstance(obj, dict):
            _log.warn("mqtt.cmdack.drop", reason="invalid_payload", topic=topic)
            return

        request_id = obj.get("request_id")
        status = obj.get("status")
        ts = obj.get("ts")
        detail = obj.get("detail")

        if not isinstance(request_id, str) or not request_id:
            return
        if not isinstance(status, str) or not status:
            return
        if not isinstance(ts, (int, float)) or isinstance(ts, bool):
            ts = int(datetime.now(UTC).timestamp() * 1000)
        ts_ms = int(ts)
        if detail is not None and not isinstance(detail, str):
            detail = str(detail)

        ack = CmdAck(
            device_key=device_key,
            request_id=request_id,
            status=status,
            detail=detail,
            ts_ms=ts_ms,
            raw=obj,
        )

        with self._pending_lock:
            pending = self._pending.get(request_id)

        if pending is None:
            return

        loop, future = pending
        if future.done():
            return

        loop.call_soon_threadsafe(future.set_result, ack)
