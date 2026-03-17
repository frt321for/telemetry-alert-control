from __future__ import annotations

from datetime import datetime

from sqlmodel import Field, SQLModel

from iot_platform.models._time import utcnow


class User(SQLModel, table=True):
    __tablename__ = "users"

    id: int | None = Field(default=None, primary_key=True)
    username: str = Field(index=True, unique=True, max_length=64)
    password_hash: str = Field(max_length=255)
    role_id: int = Field(foreign_key="roles.id", index=True)
    is_active: bool = Field(default=True)
    created_at: datetime = Field(default_factory=utcnow)

