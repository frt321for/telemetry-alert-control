from __future__ import annotations

from sqlmodel import Session, select

from iot_platform.auth.password import hash_password
from iot_platform.models import Role, User
from iot_platform.settings import Settings


def ensure_bootstrap(session: Session, settings: Settings) -> None:
    _ensure_roles(session)
    _ensure_initial_admin(session, settings)


def _ensure_roles(session: Session) -> None:
    existing = set(session.exec(select(Role.name)).all())
    desired = {
        "admin": "Administrator",
        "operator": "Operator",
        "viewer": "Viewer",
    }

    changed = False
    for name, desc in desired.items():
        if name in existing:
            continue
        session.add(Role(name=name, description=desc))
        changed = True

    if changed:
        session.commit()


def _ensure_initial_admin(session: Session, settings: Settings) -> None:
    any_user = session.exec(select(User.id)).first()
    if any_user is not None:
        return

    admin_role = session.exec(select(Role).where(Role.name == "admin")).one()
    assert admin_role.id is not None

    session.add(
        User(
            username=settings.bootstrap_admin_username,
            password_hash=hash_password(settings.bootstrap_admin_password),
            role_id=admin_role.id,
        )
    )
    session.commit()

