import asyncio
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logging import get_logger
from app.db.models import ResearchSession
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


@router.post("/sessions", response_model=CreateSessionResponse, status_code=status.HTTP_201_CREATED)
async def create_session(
    payload: CreateSessionRequest,
    db: AsyncSession = Depends(get_db),
) -> CreateSessionResponse:
    row = ResearchSession(query=(payload.query or "").strip(), status="draft")
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return CreateSessionResponse(session_id=row.id, status=row.status)


@router.post("", response_model=StartResearchResponse, status_code=status.HTTP_202_ACCEPTED)
async def start_research(
    payload: StartResearchRequest,
    db: AsyncSession = Depends(get_db),
) -> StartResearchResponse:
    if payload.session_id:
        session_row = await db.get(ResearchSession, payload.session_id)
        if session_row is None:
            raise HTTPException(status_code=404, detail="session not found")
        if session_row.status not in {"draft", "failed"}:
            raise HTTPException(
                status_code=409,
                detail=f"session is already {session_row.status}",
            )
        session_row.query = payload.query
        session_row.status = "running"
    else:
        session_row = ResearchSession(query=payload.query, status="running")
        db.add(session_row)

    await db.commit()
    await db.refresh(session_row)

    asyncio.create_task(run_session(str(session_row.id), payload.query))
    log.info("research.started", session_id=str(session_row.id))
    return StartResearchResponse(session_id=session_row.id, status=session_row.status)


@router.get("/{session_id}", response_model=dict)
async def get_session(
    session_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> dict:
    row = await db.get(ResearchSession, session_id)
    if row is None:
        raise HTTPException(status_code=404, detail="session not found")
    return {
        "id": str(row.id),
        "query": row.query,
        "status": row.status,
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "completed_at": row.completed_at.isoformat() if row.completed_at else None,
    }
