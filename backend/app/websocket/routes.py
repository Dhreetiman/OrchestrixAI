import asyncio

from fastapi import APIRouter, HTTPException, Query, WebSocket, WebSocketDisconnect

from app.core.auth import decode_token
from app.core.logging import get_logger
from app.db.models import ResearchSession, User
from app.db.session import SessionLocal
from app.websocket.manager import subscribe_session

router = APIRouter(tags=["ws"])
log = get_logger("ws")

# Custom WS close codes
_WS_UNAUTHORIZED = 4401
_WS_FORBIDDEN = 4403


@router.websocket("/ws/{session_id}")
async def session_socket(
    ws: WebSocket,
    session_id: str,
    token: str | None = Query(default=None),
) -> None:
    # Authenticate first; only accept the upgrade once we've verified ownership.
    if not token:
        await ws.close(code=_WS_UNAUTHORIZED)
        return

    try:
        user_id = decode_token(token)
    except HTTPException:
        await ws.close(code=_WS_UNAUTHORIZED)
        return

    try:
        owns = await _owns_session(user_id, session_id)
    except Exception:
        log.exception("ws.ownership_check_failed", session_id=session_id)
        await ws.close(code=_WS_FORBIDDEN)
        return
    if not owns:
        await ws.close(code=_WS_FORBIDDEN)
        return

    await ws.accept()
    log.info("ws.connected", session_id=session_id, user_id=str(user_id))

    try:
        async with subscribe_session(session_id) as events:
            async for payload in events:
                await ws.send_text(payload)
    except WebSocketDisconnect:
        log.info("ws.disconnected", session_id=session_id)
    except asyncio.CancelledError:
        raise
    except Exception as exc:
        log.exception("ws.error", session_id=session_id, error=str(exc))
        await ws.close(code=1011)


async def _owns_session(user_id, session_id_str: str) -> bool:
    import uuid

    try:
        sid = uuid.UUID(session_id_str)
    except ValueError:
        return False
    async with SessionLocal() as db:
        row = await db.get(ResearchSession, sid)
        if row is None:
            return False
        # Confirm the user exists (defends against stale tokens for deleted users).
        user = await db.get(User, user_id)
        if user is None:
            return False
        return row.user_id == user_id
