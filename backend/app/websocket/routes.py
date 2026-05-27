import asyncio

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.core.logging import get_logger
from app.websocket.manager import subscribe_session

router = APIRouter(tags=["ws"])
log = get_logger("ws")


@router.websocket("/ws/{session_id}")
async def session_socket(ws: WebSocket, session_id: str) -> None:
    await ws.accept()
    log.info("ws.connected", session_id=session_id)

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
