from __future__ import annotations

from sqlalchemy.engine import Engine
from sqlalchemy.pool import StaticPool
from sqlmodel import create_engine

POSTGRES_CONNECT_OPTIONS = '-c idle_in_transaction_session_timeout=15000 -c lock_timeout=5000'


def create_db_engine(database_url: str) -> Engine:
    connect_args: dict[str, object] = {}
    if database_url.startswith("sqlite"):
        connect_args = {"check_same_thread": False}
        if database_url in {"sqlite://", "sqlite:///:memory:"} or ":memory:" in database_url:
            return create_engine(
                database_url,
                connect_args=connect_args,
                poolclass=StaticPool,
                pool_pre_ping=True,
            )
    else:
        connect_args = {"options": POSTGRES_CONNECT_OPTIONS}

    return create_engine(database_url, connect_args=connect_args, pool_pre_ping=True)
