"""Attendance reporting & CSV/analytics aggregation."""
import csv
import io
import uuid
from datetime import date
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..models import AttendanceLog, Employee


class ReportService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def monthly_csv(self, tenant_id: uuid.UUID, year: int, month: int) -> str:
        start = date(year, month, 1)
        end = date(year + (month == 12), (month % 12) + 1, 1)
        stmt = (
            select(AttendanceLog, Employee)
            .join(Employee, Employee.id == AttendanceLog.employee_id)
            .where(
                AttendanceLog.tenant_id == tenant_id,
                AttendanceLog.attendance_date >= start,
                AttendanceLog.attendance_date < end,
            )
            .order_by(AttendanceLog.attendance_date)
        )
        rows = (await self.db.execute(stmt)).all()

        buf = io.StringIO()
        w = csv.writer(buf)
        w.writerow(["Date", "Employee", "Code", "Dept", "Check In", "Check Out",
                    "Status", "Late (min)", "Hours"])
        for log, emp in rows:
            w.writerow([
                log.attendance_date, emp.full_name, emp.employee_code or "",
                emp.department or "",
                log.check_in_at.strftime("%H:%M") if log.check_in_at else "",
                log.check_out_at.strftime("%H:%M") if log.check_out_at else "",
                log.status, log.late_by_min, log.working_hours or 0,
            ])
        return buf.getvalue()

    async def weekly_rates(self, tenant_id: uuid.UUID, days: list[date]) -> list[dict]:
        out = []
        for d in days:
            logs = (await self.db.execute(
                select(AttendanceLog).where(
                    AttendanceLog.tenant_id == tenant_id,
                    AttendanceLog.attendance_date == d,
                )
            )).scalars().all()
            present = sum(1 for l in logs if l.status in ("present", "late"))
            total = (await self.db.execute(
                select(Employee).where(Employee.tenant_id == tenant_id, Employee.is_active.is_(True))
            )).scalars().all()
            total_n = len(total)
            out.append({"date": d.isoformat(),
                        "rate": round(present / total_n * 100, 1) if total_n else 0})
        return out
