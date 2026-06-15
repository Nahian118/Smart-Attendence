import uuid, json
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ...dependencies import get_db, get_current_user, get_redis, role_required, CurrentUser
from ...models import Alert

router = APIRouter()


@router.get("", summary="List alerts for the tenant (newest first)")
async def list_alerts(
    alert_type: Optional[str] = None,
    unacked_only: bool = False,
    page: int = 1,
    page_size: int = 50,
    db: AsyncSession = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
):
    stmt = select(Alert).where(Alert.tenant_id == user.tenant_id)
    if alert_type:
        stmt = stmt.where(Alert.alert_type == alert_type)
    if unacked_only:
        stmt = stmt.where(Alert.is_acknowledged.is_(False))
    stmt = stmt.order_by(Alert.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    rows = (await db.execute(stmt)).scalars().all()
    return [
        {"id": str(a.id), "type": a.alert_type, "severity": a.severity,
         "message": a.message, "employee_id": str(a.employee_id) if a.employee_id else None,
         "camera_id": str(a.camera_id) if a.camera_id else None,
         "snapshot_url": a.snapshot_url, "is_acknowledged": a.is_acknowledged,
         "created_at": a.created_at.isoformat() if a.created_at else None}
        for a in rows
    ]


@router.post("/{alert_id}/acknowledge", summary="Acknowledge an alert")
async def acknowledge(
    alert_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: CurrentUser = Depends(role_required("security")),
):
    alert = await db.get(Alert, alert_id)
    if alert and alert.tenant_id == user.tenant_id:
        alert.is_acknowledged = True
        alert.acknowledged_by = user.id
        alert.acknowledged_at = datetime.now(timezone.utc)
        await db.commit()
    return {"acknowledged": True}


@router.get("/recent", summary="Get last 50 alerts from Redis cache (fastest)")
async def recent_alerts(
    redis=Depends(get_redis),
    user: CurrentUser = Depends(get_current_user),
):
    raw = await redis.lrange(f"alerts:recent:{user.tenant_id}", 0, 49)
    return [json.loads(r) for r in raw]
