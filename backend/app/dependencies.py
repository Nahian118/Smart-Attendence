"""Shared FastAPI dependencies: DB session, Redis, current user."""
from typing import Annotated
from dataclasses import dataclass
import uuid

from fastapi import Depends, Request, Header
from sqlalchemy.ext.asyncio import AsyncSession
import redis.asyncio as aioredis

from .db.base import get_session
from .core.security import decode_token
from .core.exceptions import Unauthorized, Forbidden
from .core.security import require_role
from .config import settings


@dataclass
class CurrentUser:
    id: uuid.UUID
    tenant_id: uuid.UUID
    role: str


async def get_db() -> AsyncSession:
    async for s in get_session():
        yield s


async def get_redis(request: Request):
    if not hasattr(request.app.state, "redis"):
        request.app.state.redis = await aioredis.from_url(settings.REDIS_URL, decode_responses=True)
    return request.app.state.redis


async def get_current_user(
    authorization: Annotated[str | None, Header()] = None,
    token: str | None = None
) -> CurrentUser:
    if authorization and authorization.startswith("Bearer "):
        token_str = authorization.removeprefix("Bearer ")
    elif token:
        token_str = token
    else:
        raise Unauthorized()
    
    payload = decode_token(token_str)
    if not payload:
        raise Unauthorized("Invalid or expired token")
    return CurrentUser(
        id=uuid.UUID(payload["sub"]),
        tenant_id=uuid.UUID(payload["tenant_id"]),
        role=payload["role"],
    )


def role_required(minimum: str):
    async def _check(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if not require_role(user.role, minimum):
            raise Forbidden(f"Requires role: {minimum}")
        return user
    return _check
