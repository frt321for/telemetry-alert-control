from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from iot_platform.api.deps import get_session
from iot_platform.auth.deps import get_current_user, require_roles
from iot_platform.auth.models import AuthUser
from iot_platform.models import Zone

router = APIRouter(prefix="/api/zones", tags=["zones"])


class ZoneCreate(BaseModel):
    zone_key: str = Field(min_length=1, max_length=64)
    name: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=1000)


class ZoneUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=1000)


@router.get("")
def list_zones(
    _user: AuthUser = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> list[Zone]:
    return list(session.exec(select(Zone).order_by(Zone.zone_key)).all())


@router.post("", status_code=status.HTTP_201_CREATED)
def create_zone(
    body: ZoneCreate,
    _user: AuthUser = Depends(require_roles("admin")),
    session: Session = Depends(get_session),
) -> Zone:
    exists = session.exec(select(Zone.id).where(Zone.zone_key == body.zone_key)).first()
    if exists is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="zone_key already exists")

    zone = Zone(zone_key=body.zone_key, name=body.name, description=body.description)
    session.add(zone)
    session.commit()
    session.refresh(zone)
    return zone


@router.get("/{zone_key}")
def get_zone(
    zone_key: str,
    _user: AuthUser = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> Zone:
    zone = session.exec(select(Zone).where(Zone.zone_key == zone_key)).first()
    if zone is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="zone not found")
    return zone


@router.put("/{zone_key}")
def update_zone(
    zone_key: str,
    body: ZoneUpdate,
    _user: AuthUser = Depends(require_roles("admin")),
    session: Session = Depends(get_session),
) -> Zone:
    zone = session.exec(select(Zone).where(Zone.zone_key == zone_key)).first()
    if zone is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="zone not found")

    if body.name is not None:
        zone.name = body.name
    if body.description is not None:
        zone.description = body.description

    session.add(zone)
    session.commit()
    session.refresh(zone)
    return zone


@router.delete("/{zone_key}", status_code=status.HTTP_204_NO_CONTENT)
def delete_zone(
    zone_key: str,
    _user: AuthUser = Depends(require_roles("admin")),
    session: Session = Depends(get_session),
) -> None:
    zone = session.exec(select(Zone).where(Zone.zone_key == zone_key)).first()
    if zone is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="zone not found")

    session.delete(zone)
    session.commit()

