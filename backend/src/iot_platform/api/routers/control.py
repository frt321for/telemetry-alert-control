from __future__ import annotations

from fastapi import APIRouter, Depends

from iot_platform.auth.deps import require_roles
from iot_platform.auth.models import AuthUser

router = APIRouter(prefix="/api/control", tags=["control"])


@router.post("/test")
def control_test(user: AuthUser = Depends(require_roles("admin", "operator"))) -> dict[str, object]:
    return {"ok": True, "actor": {"id": user.id, "role": user.role}}

