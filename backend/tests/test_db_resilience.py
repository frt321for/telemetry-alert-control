from __future__ import annotations

from types import SimpleNamespace

import iot_platform.api.deps as api_deps
import iot_platform.db.engine as db_engine


class FakeSession:
    def __init__(self, in_transaction: bool) -> None:
        self._in_transaction = in_transaction
        self.rollback_called = False
        self.close_called = False

    def in_transaction(self) -> bool:
        return self._in_transaction

    def rollback(self) -> None:
        self.rollback_called = True

    def close(self) -> None:
        self.close_called = True


def test_get_session_rolls_back_open_transaction_on_cleanup(monkeypatch) -> None:
    fake_session = FakeSession(in_transaction=True)
    monkeypatch.setattr(api_deps, 'Session', lambda engine: fake_session)

    request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(engine=object())))
    generator = api_deps.get_session(request)

    yielded = next(generator)
    assert yielded is fake_session

    generator.close()

    assert fake_session.rollback_called is True
    assert fake_session.close_called is True


def test_get_session_closes_clean_session_without_rollback(monkeypatch) -> None:
    fake_session = FakeSession(in_transaction=False)
    monkeypatch.setattr(api_deps, 'Session', lambda engine: fake_session)

    request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(engine=object())))
    generator = api_deps.get_session(request)

    yielded = next(generator)
    assert yielded is fake_session

    generator.close()

    assert fake_session.rollback_called is False
    assert fake_session.close_called is True


def test_create_db_engine_sets_postgres_timeouts(monkeypatch) -> None:
    captured: dict[str, object] = {}

    def fake_create_engine(database_url: str, **kwargs):
        captured['database_url'] = database_url
        captured.update(kwargs)
        return 'engine'

    monkeypatch.setattr(db_engine, 'create_engine', fake_create_engine)

    engine = db_engine.create_db_engine('postgresql+psycopg://iot:secret@127.0.0.1:15432/iot')

    assert engine == 'engine'
    assert captured['database_url'] == 'postgresql+psycopg://iot:secret@127.0.0.1:15432/iot'
    assert captured['pool_pre_ping'] is True
    assert captured['connect_args'] == {
        'options': '-c idle_in_transaction_session_timeout=15000 -c lock_timeout=5000'
    }
