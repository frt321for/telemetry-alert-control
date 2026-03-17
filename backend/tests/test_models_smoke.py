from sqlmodel import SQLModel, Session

from iot_platform.db.engine import create_db_engine
from iot_platform.models import Device, Role, User, Zone


def test_models_smoke_sqlite() -> None:
    engine = create_db_engine("sqlite://")
    SQLModel.metadata.create_all(engine)

    with Session(engine) as session:
        zone = Zone(zone_key="zone-1", name="Zone 1")
        session.add(zone)
        session.commit()
        session.refresh(zone)
        assert zone.id is not None

        device = Device(device_key="dev-1", name="Dev 1", device_type="door", zone_id=zone.id)
        session.add(device)

        admin_role = Role(name="admin", description="Administrator")
        session.add(admin_role)
        session.commit()
        session.refresh(admin_role)
        assert admin_role.id is not None

        user = User(username="admin", password_hash="not-a-real-hash", role_id=admin_role.id)
        session.add(user)
        session.commit()
