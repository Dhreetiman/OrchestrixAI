import asyncio
import re
import uuid

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import get_current_user
from app.db.models import Report, ResearchSession, User
from app.db.session import get_db
from app.reports.pdf import render_report_pdf

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("")
async def list_reports(
    current: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict]:
    result = await db.execute(
        select(Report, ResearchSession)
        .join(ResearchSession, Report.session_id == ResearchSession.id)
        .where(ResearchSession.user_id == current.id)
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


async def _load_owned_report(
    session_id: uuid.UUID, db: AsyncSession, user: User
) -> tuple[Report, ResearchSession]:
    result = await db.execute(
        select(Report, ResearchSession)
        .join(ResearchSession, Report.session_id == ResearchSession.id)
        .where(Report.session_id == session_id, ResearchSession.user_id == user.id)
    )
    row = result.first()
    if row is None:
        raise HTTPException(status_code=404, detail="report not found")
    return row


@router.get("/{session_id}")
async def get_report(
    session_id: uuid.UUID,
    current: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    report, session = await _load_owned_report(session_id, db, current)
    return {
        "id": str(report.id),
        "session_id": str(session.id),
        "query": session.query,
        "content": report.content,
        "citations": report.citations or [],
        "created_at": report.created_at.isoformat(),
    }


@router.get("/{session_id}/pdf")
async def get_report_pdf(
    session_id: uuid.UUID,
    current: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    report, session = await _load_owned_report(session_id, db, current)

    pdf_bytes = await asyncio.to_thread(
        render_report_pdf,
        query=session.query,
        content_markdown=report.content,
        citations=report.citations or [],
        created_at=report.created_at,
    )

    filename = _filename_from_query(session.query)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def _filename_from_query(query: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", (query or "report").strip())[:60].strip("-").lower()
    return f"orchestrix-{slug or 'report'}.pdf"
