import uuid
from datetime import date, timedelta
from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
import io

from ...dependencies import get_db, get_current_user, CurrentUser
from ...services.report_service import ReportService

router = APIRouter()


@router.get("/monthly.csv")
async def monthly_csv(
    year: int = Query(...),
    month: int = Query(..., ge=1, le=12),
    db: AsyncSession = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
):
    service = ReportService(db)
    csv_text = await service.monthly_csv(user.tenant_id, year, month)
    return StreamingResponse(
        io.StringIO(csv_text),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=attendance_{year}_{month:02d}.csv"},
    )


@router.get("/weekly")
async def weekly(db: AsyncSession = Depends(get_db),
                 user: CurrentUser = Depends(get_current_user)):
    service = ReportService(db)
    today = date.today()
    days = [today - timedelta(days=i) for i in range(6, -1, -1)]
    return await service.weekly_rates(user.tenant_id, days)
