from __future__ import annotations

import asyncio
import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from iot_platform.api.deps import get_mqtt, get_session, get_settings
from iot_platform.auth.deps import require_roles
from iot_platform.auth.models import AuthUser
from iot_platform.alerts import ensure_command_alert
from iot_platform.models import ControlLog, Device
from iot_platform.mqtt import CmdAck, MqttService
from iot_platform.settings import Settings

router = APIRouter(prefix="/api/control", tags=["control"])


class ControlCommandRequest(BaseModel):
    device_key: str = Field(min_length=1, max_length=64)
    command: str = Field(min_length=1, max_length=64)
    params: dict[str, object] = Field(default_factory=dict)
    request_id: str | None = Field(default=None, min_length=1, max_length=64)


class ControlLogRead(BaseModel):
    request_id: str
    device_key: str
    command: str
    params: dict[str, object] | None
    status: str
    attempts: int
    last_error: str | None
    ack_payload: dict[str, object] | None


def _utcnow_ms() -> int:
    return int(datetime.now(UTC).timestamp() * 1000)


def _generate_request_id() -> str:
    return f"req-{uuid.uuid4().hex}"


def _to_read(log: ControlLog, *, device_key: str) -> ControlLogRead:
    return ControlLogRead(
        request_id=log.request_id,
        device_key=device_key,
        command=log.command,
        params=log.params,
        status=log.status,
        attempts=log.attempts,
        last_error=log.last_error,
        ack_payload=log.ack_payload,
    )


@router.post("/test")
def control_test(user: AuthUser = Depends(require_roles("admin", "operator"))) -> dict[str, object]:
    return {"ok": True, "actor": {"id": user.id, "role": user.role}}


@router.post("/commands")
async def send_command(
    body: ControlCommandRequest,
    _user: AuthUser = Depends(require_roles("admin", "operator")),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
    mqtt_svc: MqttService | None = Depends(get_mqtt),
) -> ControlLogRead:
    if mqtt_svc is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="mqtt not available",
        )

    device = session.exec(select(Device).where(Device.device_key == body.device_key)).first()
    if device is None or device.id is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="device not found")

    request_id = body.request_id or _generate_request_id()

    existing = session.exec(select(ControlLog).where(ControlLog.request_id == request_id)).first()
    if existing is not None:
        return _to_read(existing, device_key=body.device_key)

    log = ControlLog(
        request_id=request_id,
        device_id=device.id,
        command=body.command,
        params=body.params,
        status="pending",
        attempts=0,
        last_error=None,
        ack_payload=None,
    )
    session.add(log)
    session.commit()
    session.refresh(log)

    ack_timeout_ms = int(settings.control_ack_timeout_ms)
    max_attempts = int(settings.control_max_attempts)

    for attempt in range(1, max_attempts + 1):
        log.attempts = attempt
        log.status = "pending"
        log.last_error = None
        log.updated_at = datetime.now(UTC)
        session.add(log)
        session.commit()

        mqtt_svc.publish_cmd(
            device_key=body.device_key,
            payload={
                "request_id": request_id,
                "command": body.command,
                "params": body.params,
                "ts": _utcnow_ms(),
            },
        )

        try:
            ack: CmdAck = await mqtt_svc.wait_for_ack(request_id=request_id, timeout_ms=ack_timeout_ms)
        except asyncio.TimeoutError:
            log.last_error = "ack timeout"
            log.updated_at = datetime.now(UTC)
            session.add(log)
            session.commit()
            continue

        log.ack_payload = ack.raw
        log.updated_at = datetime.now(UTC)
        if ack.status == "ok":
            log.status = "ok"
        elif ack.status == "timeout":
            log.status = "timeout"
            ensure_command_alert(
                session,
                device=device,
                request_id=request_id,
                alert_type="command.timeout",
                title=f"命令超时：{body.command}",
                detail=ack.detail,
            )
        else:
            log.status = "error"
            if ack.detail:
                log.last_error = ack.detail
            ensure_command_alert(
                session,
                device=device,
                request_id=request_id,
                alert_type="command.failed",
                title=f"命令失败：{body.command}",
                detail=ack.detail,
            )

        session.add(log)
        session.commit()
        session.refresh(log)
        return _to_read(log, device_key=body.device_key)

    log.status = "timeout"
    log.updated_at = datetime.now(UTC)
    ensure_command_alert(
        session,
        device=device,
        request_id=request_id,
        alert_type="command.timeout",
        title=f"命令超时：{body.command}",
        detail=log.last_error,
    )
    session.add(log)
    session.commit()
    session.refresh(log)
    return _to_read(log, device_key=body.device_key)
