from __future__ import annotations

import structlog
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlmodel import Session, SQLModel

from iot_platform.api.routers.auth import router as auth_router
from iot_platform.api.routers.alerts import router as alerts_router
from iot_platform.api.routers.control import router as control_router
from iot_platform.api.routers.control_logs import router as control_logs_router
from iot_platform.api.routers.devices import router as devices_router
from iot_platform.api.routers.health import router as health_router
from iot_platform.api.routers.telemetry import router as telemetry_router
from iot_platform.api.routers.users import router as users_router
from iot_platform.api.routers.zones import router as zones_router
from iot_platform.auth.bootstrap import ensure_bootstrap
from iot_platform.db.engine import create_db_engine
from iot_platform.logging import configure_logging
from iot_platform.mqtt import MqttService
from iot_platform.settings import Settings
from iot_platform.tsdb.influx import InfluxService


def create_app() -> FastAPI:
    settings = Settings()
    configure_logging(settings.log_level)
    log = structlog.get_logger(__name__)

    engine = create_db_engine(settings.database_url)
    influx: InfluxService | None = None
    if settings.influx_url and settings.influx_token:
        influx = InfluxService(
            url=settings.influx_url,
            token=settings.influx_token,
            org=settings.influx_org,
            bucket=settings.influx_bucket,
        )

    mqtt_svc: MqttService | None = None
    if settings.mqtt_enabled:
        mqtt_svc = MqttService(settings=settings, engine=engine, influx=influx)

    app = FastAPI(title="IoT Platform MVP")
    app.state.settings = settings
    app.state.engine = engine
    app.state.influx = influx
    app.state.mqtt = mqtt_svc

    origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
    if origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=origins if origins != ["*"] else ["*"],
            allow_credentials=True,
            allow_methods=["*"],
            allow_headers=["*"],
        )

    @app.on_event("startup")
    def _startup() -> None:
        if settings.db_auto_create:
            SQLModel.metadata.create_all(engine)

        with Session(engine) as session:
            ensure_bootstrap(session, settings)

        if influx is None:
            log.info("influx.skip", reason="not_configured")
        else:
            log.info(
                "influx.health",
                ok=influx.health(),
                url=influx.url,
                org=influx.org,
                bucket=influx.bucket,
            )

        if mqtt_svc is None:
            log.info("mqtt.skip", reason="not_enabled")
        else:
            try:
                mqtt_svc.start()
            except Exception:
                log.exception("mqtt.start_failed", host=mqtt_svc.host, port=mqtt_svc.port)

    @app.on_event("shutdown")
    def _shutdown() -> None:
        if influx is not None:
            influx.close()
        if mqtt_svc is not None:
            mqtt_svc.stop()

    @app.get("/healthz")
    def healthz() -> dict[str, str]:
        return {"status": "ok"}

    app.include_router(auth_router)
    app.include_router(alerts_router)
    app.include_router(control_router)
    app.include_router(control_logs_router)
    app.include_router(zones_router)
    app.include_router(devices_router)
    app.include_router(telemetry_router)
    app.include_router(users_router)
    app.include_router(health_router)

    return app


app = create_app()
