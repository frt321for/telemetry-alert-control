from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlmodel import Session, select

from iot_platform.api.deps import get_session, get_settings
from iot_platform.auth.deps import get_current_user
from iot_platform.auth.jwt import create_access_token
from iot_platform.auth.models import AuthUser
from iot_platform.auth.password import verify_password
from iot_platform.models import Role, User
from iot_platform.settings import Settings

router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    role: str


@router.post("/login", response_model=TokenResponse)
def login(
    body: LoginRequest,
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> TokenResponse:
    user = session.exec(select(User).where(User.username == body.username)).first()
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    role = session.get(Role, user.role_id)
    if role is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    assert user.id is not None
    token = create_access_token(
        user_id=user.id,
        role=role.name,
        secret=settings.jwt_secret,
        expires_minutes=settings.jwt_expires_minutes,
    )
    return TokenResponse(
        access_token=token,
        expires_in=settings.jwt_expires_minutes * 60,
        role=role.name,
    )


@router.get("/me")
def me(user: AuthUser = Depends(get_current_user)) -> AuthUser:
    return user
