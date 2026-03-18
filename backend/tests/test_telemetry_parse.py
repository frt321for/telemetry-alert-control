import pytest


def test_parse_telemetry_ok() -> None:
    from iot_platform.telemetry import parse_telemetry_message

    parsed = parse_telemetry_message(
        topic="iot/v1/telemetry/dev-001",
        payload=b'{"ts":1710000000000,"metrics":{"temperature_c":23.5,"humidity_pct":45.2}}',
        now_ms=123,
    )

    assert parsed.device_key == "dev-001"
    assert parsed.ts_ms == 1710000000000
    assert parsed.metrics["temperature_c"] == 23.5
    assert parsed.metrics["humidity_pct"] == 45.2


def test_parse_telemetry_requires_metrics() -> None:
    from iot_platform.telemetry import TelemetryParseError, parse_telemetry_message

    with pytest.raises(TelemetryParseError):
        parse_telemetry_message(
            topic="iot/v1/telemetry/dev-001",
            payload=b'{"ts":1710000000000}',
            now_ms=1,
        )


def test_parse_telemetry_ts_defaults_to_now() -> None:
    from iot_platform.telemetry import parse_telemetry_message

    parsed = parse_telemetry_message(
        topic="iot/v1/telemetry/dev-001",
        payload=b'{"metrics":{"temperature_c":23.5}}',
        now_ms=999,
    )

    assert parsed.ts_ms == 999


def test_parse_telemetry_rejects_non_numeric() -> None:
    from iot_platform.telemetry import TelemetryParseError, parse_telemetry_message

    with pytest.raises(TelemetryParseError):
        parse_telemetry_message(
            topic="iot/v1/telemetry/dev-001",
            payload=b'{"metrics":{"temperature_c":"hot"}}',
            now_ms=1,
        )


def test_parse_telemetry_rejects_bad_topic() -> None:
    from iot_platform.telemetry import TelemetryParseError, parse_telemetry_message

    with pytest.raises(TelemetryParseError):
        parse_telemetry_message(
            topic="iot/v1/telemetry",
            payload=b'{"metrics":{"temperature_c":1}}',
            now_ms=1,
        )

