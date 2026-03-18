from __future__ import annotations

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlmodel import Session, select

from iot_platform.api.deps import get_session, get_settings
from iot_platform.auth.deps import get_current_user, require_roles
from iot_platform.auth.models import AuthUser
from iot_platform.alerts import ensure_device_offline_alert
from iot_platform.models import Device, Zone
from iot_platform.models._time import ensure_utc
from iot_platform.settings import Settings

router = APIRouter(prefix="/api/devices", tags=["devices"])


class DeviceCreate(BaseModel):
    device_key: str = Field(min_length=1, max_length=64)
    name: str = Field(min_length=1, max_length=200)
    device_type: str = Field(min_length=1, max_length=64)
    zone_key: str = Field(min_length=1, max_length=64)
    capabilities: dict[str, object] | None = None


class DeviceUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    device_type: str | None = Field(default=None, min_length=1, max_length=64)
    zone_key: str | None = Field(default=None, min_length=1, max_length=64)
    capabilities: dict[str, object] | None = None


class DeviceRead(BaseModel):
    device_key: str
    name: str
    device_type: str
    zone_key: str | None
    status: str
    last_seen_at: datetime | None
    capabilities: dict[str, object] | None


class DeviceListResponse(BaseModel):
    total: int
    limit: int
    offset: int
    items: list[DeviceRead]


def _to_read(device: Device, zone_key: str | None) -> DeviceRead:
    return DeviceRead(
        device_key=device.device_key,
        name=device.name,
        device_type=device.device_type,
        zone_key=zone_key,
        status=device.status,
        last_seen_at=ensure_utc(device.last_seen_at),
        capabilities=device.capabilities,
    )


def _utcnow_naive() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


def _infer_status(
    *,
    last_seen_at: datetime | None,
    now: datetime,
    offline_after_seconds: int,
) -> str:
    if last_seen_at is None:
        return "offline"
    if last_seen_at.tzinfo is not None:
        last_seen_at = last_seen_at.astimezone(UTC).replace(tzinfo=None)
    return (
        "online"
        if (now - last_seen_at) <= timedelta(seconds=offline_after_seconds)
        else "offline"
    )


@router.get("")
def list_devices(
    zone_key: str | None = None,
    device_type: str | None = None,
    status_filter: str | None = Query(default=None, alias="status"),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    _user: AuthUser = Depends(get_current_user),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> DeviceListResponse:
    now = _utcnow_naive()
    cutoff = now - timedelta(seconds=settings.device_offline_after_seconds)

    stmt = select(Device, Zone).select_from(Device).join(Zone, isouter=True)
    count_stmt = select(func.count(Device.id)).select_from(Device).join(Zone, isouter=True)

    if zone_key:
        stmt = stmt.where(Zone.zone_key == zone_key)
        count_stmt = count_stmt.where(Zone.zone_key == zone_key)
    if device_type:
        stmt = stmt.where(Device.device_type == device_type)
        count_stmt = count_stmt.where(Device.device_type == device_type)
    if status_filter:
        if status_filter == "online":
            stmt = stmt.where(Device.last_seen_at.is_not(None), Device.last_seen_at >= cutoff)
            count_stmt = count_stmt.where(
                Device.last_seen_at.is_not(None),
                Device.last_seen_at >= cutoff,
            )
        elif status_filter == "offline":
            stmt = stmt.where((Device.last_seen_at.is_(None)) | (Device.last_seen_at < cutoff))
            count_stmt = count_stmt.where(
                (Device.last_seen_at.is_(None)) | (Device.last_seen_at < cutoff)
            )
        else:
            stmt = stmt.where(Device.status == status_filter)
            count_stmt = count_stmt.where(Device.status == status_filter)

    total = session.exec(count_stmt).one()
    rows = session.exec(stmt.order_by(Device.device_key).offset(offset).limit(limit)).all()
    items: list[DeviceRead] = []
    changed = False
    for device, zone in rows:
        inferred = _infer_status(
            last_seen_at=device.last_seen_at,
            now=now,
            offline_after_seconds=settings.device_offline_after_seconds,
        )
        if device.status != inferred:
            prev = device.status
            device.status = inferred
            session.add(device)
            changed = True
            if inferred == "offline" and prev != "offline":
                ensure_device_offline_alert(session, device=device)
        items.append(_to_read(device, zone.zone_key if zone else None))

    if changed:
        session.commit()

    return DeviceListResponse(total=total, limit=limit, offset=offset, items=items)


@router.post("", status_code=status.HTTP_201_CREATED)
def create_device(
    body: DeviceCreate,
    _user: AuthUser = Depends(require_roles("admin")),
    session: Session = Depends(get_session),
) -> DeviceRead:
    exists = session.exec(select(Device.id).where(Device.device_key == body.device_key)).first()
    if exists is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="device_key already exists",
        )

    zone = session.exec(select(Zone).where(Zone.zone_key == body.zone_key)).first()
    if zone is None or zone.id is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="zone_key not found")

    device = Device(
        device_key=body.device_key,
        name=body.name,
        device_type=body.device_type,
        zone_id=zone.id,
        capabilities=body.capabilities,
        status="offline",
        last_seen_at=None,
    )
    session.add(device)
    session.commit()
    session.refresh(device)
    return _to_read(device, zone.zone_key)


@router.get("/{device_key}")
def get_device(
    device_key: str,
    _user: AuthUser = Depends(get_current_user),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> DeviceRead:
    row = session.exec(
        select(Device, Zone).join(Zone, isouter=True).where(Device.device_key == device_key)
    ).first()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="device not found")

    device, zone = row
    inferred = _infer_status(
        last_seen_at=device.last_seen_at,
        now=_utcnow_naive(),
        offline_after_seconds=settings.device_offline_after_seconds,
    )
    if device.status != inferred:
        prev = device.status
        device.status = inferred
        if inferred == "offline" and prev != "offline":
            ensure_device_offline_alert(session, device=device)
        session.add(device)
        session.commit()
        session.refresh(device)
    return _to_read(device, zone.zone_key if zone else None)


@router.put("/{device_key}")
def update_device(
    device_key: str,
    body: DeviceUpdate,
    _user: AuthUser = Depends(require_roles("admin")),
    session: Session = Depends(get_session),
) -> DeviceRead:
    row = session.exec(
        select(Device, Zone).join(Zone, isouter=True).where(Device.device_key == device_key)
    ).first()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="device not found")

    device, zone = row

    if body.name is not None:
        device.name = body.name
    if body.device_type is not None:
        device.device_type = body.device_type
    if body.zone_key is not None:
        new_zone = session.exec(select(Zone).where(Zone.zone_key == body.zone_key)).first()
        if new_zone is None or new_zone.id is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="zone_key not found",
            )
        device.zone_id = new_zone.id
        zone = new_zone
    if body.capabilities is not None:
        device.capabilities = body.capabilities

    session.add(device)
    session.commit()
    session.refresh(device)
    return _to_read(device, zone.zone_key if zone else None)


@router.post("/{device_key}/touch")
def touch_device(
    device_key: str,
    _user: AuthUser = Depends(require_roles("admin", "operator")),
    session: Session = Depends(get_session),
) -> DeviceRead:
    row = session.exec(
        select(Device, Zone).join(Zone, isouter=True).where(Device.device_key == device_key)
    ).first()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="device not found")

    device, zone = row
    device.last_seen_at = _utcnow_naive()
    device.status = "online"
    session.add(device)
    session.commit()
    session.refresh(device)
    return _to_read(device, zone.zone_key if zone else None)
