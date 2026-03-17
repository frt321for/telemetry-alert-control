from __future__ import annotations

from datetime import datetime

from sqlalchemy import JSON, Column
from sqlmodel import Field, SQLModel

from iot_platform.models._time import utcnow


class ControlLog(SQLModel, table=True):
    __tablename__ = "control_logs"

    id: int | None = Field(default=None, primary_key=True)
    request_id: str = Field(index=True, unique=True, max_length=64)

    device_id: int = Field(foreign_key="devices.id", index=True)
    command: str = Field(max_length=64)
    params: dict[str, object] | None = Field(default=None, sa_column=Column(JSON))

    status: str = Field(default="pending", index=True, max_length=16)
    attempts: int = Field(default=0)
    last_error: str | None = Field(default=None, max_length=2000)
    ack_payload: dict[str, object] | None = Field(default=None, sa_column=Column(JSON))

    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)
