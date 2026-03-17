from __future__ import annotations

from sqlmodel import Field, SQLModel


class Zone(SQLModel, table=True):
    __tablename__ = "zones"

    id: int | None = Field(default=None, primary_key=True)
    zone_key: str = Field(index=True, unique=True, max_length=64)
    name: str = Field(max_length=200)
    description: str | None = Field(default=None, max_length=1000)

