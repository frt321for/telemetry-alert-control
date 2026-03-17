from __future__ import annotations

from fastapi import FastAPI
from sqlmodel import Session, SQLModel

from iot_platform.api.routers.auth import router as auth_router
from iot_platform.api.routers.control import router as control_router
from iot_platform.auth.bootstrap import ensure_bootstrap
from iot_platform.db.engine import create_db_engine
from iot_platform.logging import configure_logging
from iot_platform.settings import Settings


def create_app() -> FastAPI:
    settings = Settings()
    configure_logging(settings.log_level)

    engine = create_db_engine(settings.database_url)

    app = FastAPI(title="IoT Platform MVP")
    app.state.settings = settings
    app.state.engine = engine

    @app.on_event("startup")
    def _startup() -> None:
        if settings.db_auto_create:
            SQLModel.metadata.create_all(engine)

        with Session(engine) as session:
            ensure_bootstrap(session, settings)

    @app.get("/healthz")
    def healthz() -> dict[str, str]:
        return {"status": "ok"}

    app.include_router(auth_router)
    app.include_router(control_router)

    return app


app = create_app()
