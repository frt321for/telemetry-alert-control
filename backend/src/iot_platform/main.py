from __future__ import annotations

from fastapi import FastAPI

from iot_platform.logging import configure_logging


def create_app() -> FastAPI:
    configure_logging()
    app = FastAPI(title="IoT Platform MVP")

    @app.get("/healthz")
    def healthz() -> dict[str, str]:
        return {"status": "ok"}

    return app


app = create_app()

