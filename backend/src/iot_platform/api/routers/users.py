from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlmodel import Session, select

from iot_platform.api.deps import get_session
from iot_platform.auth.deps import require_roles
from iot_platform.auth.models import AuthUser
from iot_platform.models import Role, User
from iot_platform.models._time import ensure_utc

router = APIRouter(prefix="/api/users", tags=["users"])


class UserRow(BaseModel):
    username: str
    role: str
    is_active: bool
    created_at: datetime


@router.get("")
def list_users(
    _user: AuthUser = Depends(require_roles("admin")),
    session: Session = Depends(get_session),
) -> list[UserRow]:
    rows = session.exec(select(User, Role).join(Role).order_by(User.created_at.asc(), User.username.asc())).all()
    return [
        UserRow(
            username=user.username,
            role=role.name,
            is_active=user.is_active,
            created_at=ensure_utc(user.created_at),
        )
        for user, role in rows
    ]
