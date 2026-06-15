"""FastAPI application factory."""
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import redis.asyncio as aioredis
from prometheus_client import make_asgi_app

from .config import settings
from .core.middleware import TenantMiddleware, RateLimitMiddleware
from .api.v1 import auth, attendance, employees, enrollment, cameras, reports, ws, alerts, analytics


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.redis = await aioredis.from_url(settings.REDIS_URL, decode_responses=True)
    yield
    await app.state.redis.close()


app = FastAPI(
    title="Smart Attendance API",
    version="1.1.0",
    lifespan=lifespan,
    docs_url="/api/docs",
    redoc_url="/api/redoc",
)

app.add_middleware(TenantMiddleware)
app.add_middleware(RateLimitMiddleware, requests_per_minute=1000)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Original routes
app.include_router(auth.router,        prefix="/api/v1/auth",        tags=["auth"])
app.include_router(attendance.router,  prefix="/api/v1/attendance",  tags=["attendance"])
app.include_router(employees.router,   prefix="/api/v1/employees",   tags=["employees"])
app.include_router(enrollment.router,  prefix="/api/v1/enrollment",  tags=["enrollment"])
app.include_router(cameras.router,     prefix="/api/v1/cameras",     tags=["cameras"])
app.include_router(reports.router,     prefix="/api/v1/reports",     tags=["reports"])
# New routes matching PRD §5.2, §5.3, §5.4
app.include_router(alerts.router,      prefix="/api/v1/alerts",      tags=["alerts"])
app.include_router(analytics.router,   prefix="/api/v1/analytics",   tags=["analytics"])
# WebSocket
app.include_router(ws.router,          prefix="/ws",                 tags=["websocket"])

app.mount("/metrics", make_asgi_app())


@app.get("/health", tags=["system"])
async def health():
    return {"status": "ok", "version": "1.1.0", "environment": settings.ENVIRONMENT}
