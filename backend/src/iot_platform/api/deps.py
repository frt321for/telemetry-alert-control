from __future__ import annotations

from collections.abc import Iterator

from fastapi import Request
from sqlalchemy.engine import Engine
from sqlmodel import Session

from iot_platform.settings import Settings
from iot_platform.tsdb.influx import InfluxService


def get_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_engine(request: Request) -> Engine:
    return request.app.state.engine


def get_session(request: Request) -> Iterator[Session]:
    engine = get_engine(request)
    with Session(engine) as session:
        yield session


def get_influx(request: Request) -> InfluxService | None:
    return getattr(request.app.state, "influx", None)

