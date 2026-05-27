import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Report, ResearchSession
from app.db.session import get_db

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("")
async def list_reports(db: AsyncSession = Depends(get_db)) -> list[dict]:
    result = await db.execute(
        select(Report, ResearchSession)
        .join(ResearchSession, Report.session_id == ResearchSession.id)
        .order_by(Report.created_at.desc())
        .limit(50)
    )
    rows = result.all()
    return [
        {
            "id": str(report.id),
            "session_id": str(session.id),
            "query": session.query,
            "created_at": report.created_at.isoformat(),
        }
        for report, session in rows
    ]


@router.get("/{session_id}")
async def get_report(
    session_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> dict:
    result = await db.execute(
        select(Report, ResearchSession)
        .join(ResearchSession, Report.session_id == ResearchSession.id)
        .where(Report.session_id == session_id)
    )
    row = result.first()
    if row is None:
        raise HTTPException(status_code=404, detail="report not found")
    report, session = row
    return {
        "id": str(report.id),
        "session_id": str(session.id),
        "query": session.query,
        "content": report.content,
        "citations": report.citations or [],
        "created_at": report.created_at.isoformat(),
    }
