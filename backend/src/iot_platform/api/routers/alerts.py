from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import func
from sqlmodel import Session, select

from iot_platform.api.deps import get_session
from iot_platform.auth.deps import get_current_user, require_roles
from iot_platform.auth.models import AuthUser
from iot_platform.models import Alert, Device
from iot_platform.models._time import ensure_utc

router = APIRouter(prefix="/api/alerts", tags=["alerts"])


class AlertRow(BaseModel):
    id: int
    alert_type: str
    title: str
    device_key: str | None
    severity: str
    status: str
    request_id: str | None
    created_at: datetime
    acked_at: datetime | None
    resolved_at: datetime | None


class AlertListResponse(BaseModel):
    total: int
    limit: int
    offset: int
    items: list[AlertRow]


def _utcnow() -> datetime:
    return datetime.now(UTC)


def _to_row(alert: Alert, device_key: str | None) -> AlertRow:
    assert alert.id is not None
    return AlertRow(
        id=alert.id,
        alert_type=alert.alert_type,
        title=alert.title,
        device_key=device_key,
        severity=alert.severity,
        status=alert.status,
        request_id=alert.request_id,
        created_at=ensure_utc(alert.created_at),
        acked_at=ensure_utc(alert.acked_at),
        resolved_at=ensure_utc(alert.resolved_at),
    )


@router.get("")
def list_alerts(
    status_filter: str | None = Query(default=None, alias="status"),
    alert_type: str | None = None,
    severity: str | None = None,
    device_key: str | None = None,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    _user: AuthUser = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> AlertListResponse:
    stmt = select(Alert, Device).select_from(Alert).join(Device, isouter=True).order_by(Alert.created_at.desc())
    count_stmt = select(func.count(Alert.id)).select_from(Alert).join(Device, isouter=True)

    if status_filter:
        stmt = stmt.where(Alert.status == status_filter)
        count_stmt = count_stmt.where(Alert.status == status_filter)
    if alert_type:
        stmt = stmt.where(Alert.alert_type == alert_type)
        count_stmt = count_stmt.where(Alert.alert_type == alert_type)
    if severity:
        stmt = stmt.where(Alert.severity == severity)
        count_stmt = count_stmt.where(Alert.severity == severity)
    if device_key:
        stmt = stmt.where(Device.device_key == device_key)
        count_stmt = count_stmt.where(Device.device_key == device_key)

    total = session.exec(count_stmt).one()
    rows = session.exec(stmt.offset(offset).limit(limit)).all()
    items = [_to_row(alert, device.device_key if device else None) for alert, device in rows]
    return AlertListResponse(total=total, limit=limit, offset=offset, items=items)


@router.post("/{alert_id}/ack")
def ack_alert(
    alert_id: int,
    user: AuthUser = Depends(require_roles("admin", "operator")),
    session: Session = Depends(get_session),
) -> AlertRow:
    alert = session.exec(select(Alert, Device).join(Device, isouter=True).where(Alert.id == alert_id)).first()
    if alert is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="alert not found")

    a, d = alert
    if a.status == "resolved":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="alert already resolved")

    a.status = "acked"
    a.acked_by_user_id = user.id
    a.acked_at = _utcnow()
    session.add(a)
    session.commit()
    session.refresh(a)
    return _to_row(a, d.device_key if d else None)


@router.post("/{alert_id}/resolve")
def resolve_alert(
    alert_id: int,
    _user: AuthUser = Depends(require_roles("admin", "operator")),
    session: Session = Depends(get_session),
) -> AlertRow:
    alert = session.exec(select(Alert, Device).join(Device, isouter=True).where(Alert.id == alert_id)).first()
    if alert is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="alert not found")

    a, d = alert
    a.status = "resolved"
    a.resolved_at = _utcnow()
    session.add(a)
    session.commit()
    session.refresh(a)
    return _to_row(a, d.device_key if d else None)
