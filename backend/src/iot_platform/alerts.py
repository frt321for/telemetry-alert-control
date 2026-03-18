from __future__ import annotations

from datetime import UTC, datetime

from sqlmodel import Session, select

from iot_platform.models import Alert, Device


def utcnow() -> datetime:
    return datetime.now(UTC)


def ensure_device_offline_alert(session: Session, *, device: Device) -> Alert | None:
    if device.id is None:
        return None

    existing = session.exec(
        select(Alert.id).where(
            Alert.alert_type == "device.offline",
            Alert.device_id == device.id,
            Alert.status != "resolved",
        )
    ).first()
    if existing is not None:
        return None

    alert = Alert(
        alert_type="device.offline",
        status="open",
        severity="warning",
        device_id=device.id,
        request_id=None,
        title=f"设备离线：{device.device_key}",
        detail=None,
        created_at=utcnow(),
    )
    session.add(alert)
    return alert


def ensure_command_alert(
    session: Session,
    *,
    device: Device,
    request_id: str,
    alert_type: str,
    title: str,
    detail: str | None,
    severity: str = "danger",
) -> Alert | None:
    if device.id is None:
        return None

    existing = session.exec(
        select(Alert.id).where(
            Alert.alert_type == alert_type,
            Alert.request_id == request_id,
        )
    ).first()
    if existing is not None:
        return None

    alert = Alert(
        alert_type=alert_type,
        status="open",
        severity=severity,
        device_id=device.id,
        request_id=request_id,
        title=title,
        detail=detail,
        created_at=utcnow(),
    )
    session.add(alert)
    return alert

