from __future__ import annotations

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    log_level: str = Field(default="INFO", alias="IOT_LOG_LEVEL")

    database_url: str = Field(default="sqlite:///./iot_platform.db", alias="DATABASE_URL")
    db_auto_create: bool = Field(default=False, alias="DB_AUTO_CREATE")

    cors_origins: str = Field(
        default="http://localhost:3000,http://127.0.0.1:3000",
        alias="CORS_ORIGINS",
    )

    influx_url: str | None = Field(default=None, alias="INFLUX_URL")
    influx_org: str = Field(default="iot", alias="INFLUX_ORG")
    influx_bucket: str = Field(default="telemetry", alias="INFLUX_BUCKET")
    influx_token: str | None = Field(default=None, alias="INFLUX_TOKEN")

    device_offline_after_seconds: int = Field(default=120, alias="DEVICE_OFFLINE_AFTER_SECONDS")

    mqtt_enabled: bool = Field(default=False, alias="MQTT_ENABLED")
    mqtt_host: str = Field(default="127.0.0.1", alias="MQTT_HOST")
    mqtt_port: int = Field(default=1883, alias="MQTT_PORT")
    mqtt_username: str | None = Field(default=None, alias="MQTT_USERNAME")
    mqtt_password: str | None = Field(default=None, alias="MQTT_PASSWORD")

    control_ack_timeout_ms: int = Field(default=1500, alias="CONTROL_ACK_TIMEOUT_MS")
    control_max_attempts: int = Field(default=3, alias="CONTROL_MAX_ATTEMPTS")

    jwt_secret: str = Field(default="change_me", alias="JWT_SECRET")
    jwt_expires_minutes: int = Field(default=120, alias="JWT_EXPIRES_MINUTES")

    bootstrap_admin_username: str = Field(default="admin", alias="BOOTSTRAP_ADMIN_USERNAME")
    bootstrap_admin_password: str = Field(default="admin123", alias="BOOTSTRAP_ADMIN_PASSWORD")
