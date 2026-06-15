"""Publish recognition events to Redis pub/sub + POST to backend ingest API."""
import json
import asyncio
import httpx
import redis.asyncio as aioredis
from ..utils.logger import get_logger

log = get_logger("publisher")


class EventPublisher:
    def __init__(self, redis_url: str, backend_url: str, tenant_id: str):
        self.redis = aioredis.from_url(redis_url, decode_responses=True)
        self.backend_url = backend_url.rstrip("/")
        self.tenant_id = tenant_id
        self._client = httpx.AsyncClient(timeout=5)

    async def publish(self, event: dict):
        try:
            await self.redis.publish(f"recognition:{self.tenant_id}", json.dumps(event, default=str))
        except Exception as e:
            log.error(f"redis publish failed: {e}")

        if event.get("type") == "recognition":
            try:
                await self._client.post(
                    f"{self.backend_url}/api/v1/attendance/event",
                    params={"tenant_id": self.tenant_id},
                    json={
                        "camera_id": event["camera_id"],
                        "employee_id": event["employee_id"],
                        "track_id": event.get("track_id"),
                        "confidence": event["confidence"],
                        "is_live": event.get("is_live", True),
                        "spoof_score": event.get("spoof_score"),
                        "snapshot_url": event.get("snapshot_url"),
                        "embedding_dist": event.get("embedding_dist"),
                    },
                )
            except Exception as e:
                log.error(f"backend ingest failed: {e}")

    async def close(self):
        await self._client.aclose()
        await self.redis.close()
