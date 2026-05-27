from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import get_current_user
from app.db.models import AgentLog, ResearchSession, User
from app.db.session import get_db

router = APIRouter(prefix="/stats", tags=["stats"])


@router.get("")
async def dashboard_stats(
    current: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    # Exclude "draft" sessions: those are auto-created by the workspace page
    # on mount and aren't real research runs from the user's perspective.
    user_filter = ResearchSession.user_id == current.id
    real_session = ResearchSession.status != "draft"
    totals_row = (
        await db.execute(
            select(
                func.count(ResearchSession.id).label("total"),
                func.sum(
                    case((ResearchSession.status == "completed", 1), else_=0)
                ).label("completed"),
                func.sum(
                    case((ResearchSession.status == "failed", 1), else_=0)
                ).label("failed"),
                func.sum(
                    case((ResearchSession.status == "running", 1), else_=0)
                ).label("running"),
            ).where(user_filter, real_session)
        )
    ).first()
    total = int(totals_row.total or 0)
    completed = int(totals_row.completed or 0)
    failed = int(totals_row.failed or 0)
    running = int(totals_row.running or 0)

    duration_seconds = func.extract(
        "epoch", ResearchSession.completed_at - ResearchSession.created_at
    )
    avg_duration_row = (
        await db.execute(
            select(func.avg(duration_seconds)).where(
                user_filter,
                ResearchSession.status == "completed",
                ResearchSession.completed_at.is_not(None),
            )
        )
    ).scalar()
    avg_duration = float(avg_duration_row) if avg_duration_row is not None else 0.0

    # Last 14 days, including days with zero sessions.
    today = datetime.now(timezone.utc).date()
    start = today - timedelta(days=13)
    daily_rows = (
        await db.execute(
            select(
                func.date(ResearchSession.created_at).label("day"),
                func.count(ResearchSession.id).label("count"),
            )
            .where(user_filter, real_session, ResearchSession.created_at >= start)
            .group_by("day")
            .order_by("day")
        )
    ).all()
    by_day_map = {row.day.isoformat(): int(row.count) for row in daily_rows}
    sessions_by_day = []
    for i in range(14):
        d = (start + timedelta(days=i)).isoformat()
        sessions_by_day.append({"date": d, "count": by_day_map.get(d, 0)})

    # Agent usage: completed runs per agent.
    agent_rows = (
        await db.execute(
            select(AgentLog.agent, func.count(AgentLog.id).label("count"))
            .join(ResearchSession, AgentLog.session_id == ResearchSession.id)
            .where(
                user_filter,
                AgentLog.event_type == "AGENT_COMPLETED",
                AgentLog.agent.is_not(None),
            )
            .group_by(AgentLog.agent)
            .order_by(func.count(AgentLog.id).desc())
        )
    ).all()
    agent_usage = [{"agent": row.agent, "count": int(row.count)} for row in agent_rows]

    completion_rate = (completed / total) if total else 0.0

    return {
        "totals": {
            "total": total,
            "completed": completed,
            "failed": failed,
            "running": running,
            "completion_rate": round(completion_rate, 3),
        },
        "avg_duration_seconds": round(avg_duration, 1),
        "sessions_by_day": sessions_by_day,
        "agent_usage": agent_usage,
    }
