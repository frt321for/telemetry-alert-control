from __future__ import annotations

from collections.abc import Iterator

from sqlalchemy.engine import Engine
from sqlmodel import Session


def session_from_engine(engine: Engine) -> Iterator[Session]:
    with Session(engine) as session:
        yield session

