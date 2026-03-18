from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import func
from sqlmodel import Session, select

from iot_platform.api.deps import get_session
from iot_platform.auth.deps import get_current_user
from iot_platform.auth.models import AuthUser
from iot_platform.models import ControlLog, Device
from iot_platform.models._time import ensure_utc

router = APIRouter(prefix="/api/control-logs", tags=["control-logs"])


class ControlLogRow(BaseModel):
    request_id: str
    device_key: str
    command: str
    status: str
    attempts: int
    created_at: datetime
    updated_at: datetime


class ControlLogListResponse(BaseModel):
    total: int
    limit: int
    offset: int
    items: list[ControlLogRow]


@router.get("")
def list_control_logs(
    q: str | None = None,
    device_key: str | None = None,
    status_filter: str | None = Query(default=None, alias="status"),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    _user: AuthUser = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> ControlLogListResponse:
    stmt = select(ControlLog, Device).join(Device).order_by(ControlLog.created_at.desc())
    count_stmt = select(func.count(ControlLog.id)).select_from(ControlLog).join(Device)

    if device_key:
        stmt = stmt.where(Device.device_key == device_key)
        count_stmt = count_stmt.where(Device.device_key == device_key)

    if status_filter:
        stmt = stmt.where(ControlLog.status == status_filter)
        count_stmt = count_stmt.where(ControlLog.status == status_filter)

    if q and q.strip():
        needle = f"%{q.strip()}%"
        stmt = stmt.where((ControlLog.request_id.like(needle)) | (Device.device_key.like(needle)))
        count_stmt = count_stmt.where((ControlLog.request_id.like(needle)) | (Device.device_key.like(needle)))

    total = session.exec(count_stmt).one()
    rows = session.exec(stmt.offset(offset).limit(limit)).all()
    items = [
        ControlLogRow(
            request_id=log.request_id,
            device_key=device.device_key,
            command=log.command,
            status=log.status,
            attempts=log.attempts,
            created_at=ensure_utc(log.created_at),
            updated_at=ensure_utc(log.updated_at),
        )
        for log, device in rows
    ]
    return ControlLogListResponse(total=total, limit=limit, offset=offset, items=items)
