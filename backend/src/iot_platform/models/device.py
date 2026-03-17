from __future__ import annotations

from datetime import datetime

from sqlalchemy import JSON, Column
from sqlmodel import Field, SQLModel


class Device(SQLModel, table=True):
    __tablename__ = "devices"

    id: int | None = Field(default=None, primary_key=True)
    device_key: str = Field(index=True, unique=True, max_length=64)
    name: str = Field(max_length=200)
    device_type: str = Field(index=True, max_length=64)

    zone_id: int | None = Field(default=None, foreign_key="zones.id", index=True)

    capabilities: dict[str, object] | None = Field(
        default=None,
        sa_column=Column(JSON),
    )

    status: str = Field(default="offline", index=True, max_length=16)
    last_seen_at: datetime | None = Field(default=None)
