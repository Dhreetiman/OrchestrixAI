import asyncio
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import redis.asyncio as redis

from app.core.config import get_settings
from app.core.logging import get_logger
from app.db.models import AgentLog
from app.db.session import SessionLocal
from app.orchestrator.events import AgentEvent, EventType

_settings = get_settings()
_log = get_logger("ws.manager")

# Events that get persisted to agent_logs. TOKEN is too chatty.
_PERSISTED_EVENTS = {
    EventType.AGENT_STARTED,
    EventType.AGENT_PROGRESS,
    EventType.AGENT_COMPLETED,
    EventType.AGENT_FAILED,
    EventType.SESSION_COMPLETED,
    EventType.SESSION_FAILED,
}


def _channel(session_id: str) -> str:
    return f"session:{session_id}"


_redis_pool: redis.Redis | None = None


def get_redis() -> redis.Redis:
    global _redis_pool
    if _redis_pool is None:
        _redis_pool = redis.from_url(_settings.redis_url, decode_responses=True)
    return _redis_pool


async def wait_for_subscriber(session_id: str, timeout: float = 5.0) -> bool:
    """Block until at least one WS subscriber is listening on the session channel."""
    r = get_redis()
    channel = _channel(session_id)
    deadline = asyncio.get_event_loop().time() + timeout
    while asyncio.get_event_loop().time() < deadline:
        try:
            result = await r.pubsub_numsub(channel)
            if result and result[0][1] > 0:
                return True
        except Exception:
            pass
        await asyncio.sleep(0.05)
    return False


async def publish_event(event: AgentEvent) -> None:
    """Publish to Redis pub/sub and (for non-TOKEN events) persist to agent_logs."""
    r = get_redis()
    await r.publish(_channel(event.session_id), event.to_json())

    if event.type in _PERSISTED_EVENTS:
        try:
            async with SessionLocal() as db:
                db.add(
                    AgentLog(
                        session_id=uuid.UUID(event.session_id),
                        agent=event.agent,
                        event_type=event.type.value,
                        data=event.data or None,
                    )
                )
                await db.commit()
        except Exception:
            _log.exception("agent_log.persist_failed", session_id=event.session_id)


@asynccontextmanager
async def subscribe_session(session_id: str) -> AsyncIterator[AsyncIterator[str]]:
    """Async context manager yielding an iterator of raw JSON payloads for the session."""
    r = get_redis()
    pubsub = r.pubsub()
    await pubsub.subscribe(_channel(session_id))

    async def _iter() -> AsyncIterator[str]:
        async for msg in pubsub.listen():
            if msg.get("type") == "message":
                yield msg["data"]

    try:
        yield _iter()
    finally:
        await pubsub.unsubscribe(_channel(session_id))
        await pubsub.aclose()
