from __future__ import annotations

from datetime import datetime

from sqlmodel import Field, SQLModel

from iot_platform.models._time import utcnow


class Alert(SQLModel, table=True):
    __tablename__ = "alerts"

    id: int | None = Field(default=None, primary_key=True)

    alert_type: str = Field(index=True, max_length=64)
    status: str = Field(default="open", index=True, max_length=16)
    severity: str = Field(default="warning", index=True, max_length=16)

    device_id: int | None = Field(default=None, foreign_key="devices.id", index=True)
    request_id: str | None = Field(default=None, index=True, max_length=64)

    title: str = Field(max_length=200)
    detail: str | None = Field(default=None, max_length=2000)

    created_at: datetime = Field(default_factory=utcnow)
    acked_by_user_id: int | None = Field(default=None, foreign_key="users.id")
    acked_at: datetime | None = Field(default=None)
    resolved_at: datetime | None = Field(default=None)

