import asyncio
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import get_current_user
from app.core.logging import get_logger
from app.core.metrics import SESSIONS_STARTED
from app.core.rate_limit import limiter
from app.core.security import guard_query, sanitize
from app.db.models import ResearchSession, User
from app.db.session import get_db
from app.orchestrator.graph import run_session

router = APIRouter(prefix="/research", tags=["research"])
log = get_logger("api.research")


class CreateSessionRequest(BaseModel):
    query: str | None = Field(default=None, max_length=2000)


class CreateSessionResponse(BaseModel):
    session_id: uuid.UUID
    status: str


class StartResearchRequest(BaseModel):
    session_id: uuid.UUID | None = None
    query: str = Field(min_length=3, max_length=2000)


class StartResearchResponse(BaseModel):
    session_id: uuid.UUID
    status: str


async def _load_owned_session(
    session_id: uuid.UUID,
    db: AsyncSession,
    user: User,
) -> ResearchSession:
    row = await db.get(ResearchSession, session_id)
    if row is None or row.user_id != user.id:
        raise HTTPException(status_code=404, detail="session not found")
    return row


@router.post("/sessions", response_model=CreateSessionResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("30/minute")
async def create_session(
    request: Request,
    payload: CreateSessionRequest,
    current: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CreateSessionResponse:
    cleaned_query = sanitize(payload.query or "", max_length=2000)
    row = ResearchSession(query=cleaned_query, status="draft", user_id=current.id)
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return CreateSessionResponse(session_id=row.id, status=row.status)


@router.post("", response_model=StartResearchResponse, status_code=status.HTTP_202_ACCEPTED)
@limiter.limit("10/minute")
async def start_research(
    request: Request,
    payload: StartResearchRequest,
    current: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> StartResearchResponse:
    cleaned_query = guard_query(payload.query, field="query")
    if len(cleaned_query) < 3:
        raise HTTPException(status_code=400, detail="query is too short")

    if payload.session_id:
        session_row = await _load_owned_session(payload.session_id, db, current)
        if session_row.status not in {"draft", "failed"}:
            raise HTTPException(
                status_code=409,
                detail=f"session is already {session_row.status}",
            )
        session_row.query = cleaned_query
        session_row.status = "running"
    else:
        session_row = ResearchSession(
            query=cleaned_query, status="running", user_id=current.id
        )
        db.add(session_row)

    await db.commit()
    await db.refresh(session_row)

    asyncio.create_task(run_session(str(session_row.id), cleaned_query))
    SESSIONS_STARTED.inc()
    log.info("research.started", session_id=str(session_row.id), user_id=str(current.id))
    return StartResearchResponse(session_id=session_row.id, status=session_row.status)


@router.get("/{session_id}", response_model=dict)
async def get_session(
    session_id: uuid.UUID,
    current: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    row = await _load_owned_session(session_id, db, current)
    return {
        "id": str(row.id),
        "query": row.query,
        "status": row.status,
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "completed_at": row.completed_at.isoformat() if row.completed_at else None,
    }
