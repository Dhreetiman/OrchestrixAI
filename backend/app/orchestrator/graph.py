import time
import uuid
from datetime import datetime, timezone

from langgraph.graph import END, StateGraph
from sqlalchemy import select

from app.agents.base import Agent, GraphState
from app.agents.citation import CitationAgent
from app.agents.fact_check import FactCheckAgent
from app.agents.report_generator import ReportGeneratorAgent
from app.agents.research import ResearchAgent
from app.agents.summarization import SummarizationAgent
from app.agents.web_search import WebSearchAgent
from app.core.logging import get_logger
from app.core.metrics import AGENT_LATENCY, AGENT_RUNS, SESSIONS_FINISHED
from app.db.models import Report, ResearchSession
from app.db.session import SessionLocal
from app.orchestrator.events import AgentEvent, EventType
from app.websocket.manager import publish_event, wait_for_subscriber

log = get_logger("orchestrator")


def _instrument(agent: Agent):
    """Wrap an agent's run() to record latency and outcome in Prometheus."""

    async def run(state: GraphState) -> GraphState:
        start = time.perf_counter()
        try:
            result = await agent.run(state)
        except Exception:
            AGENT_RUNS.labels(agent.name, "failed").inc()
            AGENT_LATENCY.labels(agent.name).observe(time.perf_counter() - start)
            raise
        AGENT_RUNS.labels(agent.name, "completed").inc()
        AGENT_LATENCY.labels(agent.name).observe(time.perf_counter() - start)
        return result

    return run


def build_graph():
    research = ResearchAgent()
    web_search = WebSearchAgent()
    summarize = SummarizationAgent()
    fact_check = FactCheckAgent()
    citation = CitationAgent()
    report_gen = ReportGeneratorAgent()

    sg: StateGraph = StateGraph(GraphState)
    sg.add_node("research", _instrument(research))
    sg.add_node("web_search", _instrument(web_search))
    sg.add_node("summarization", _instrument(summarize))
    sg.add_node("fact_check", _instrument(fact_check))
    sg.add_node("citation", _instrument(citation))
    sg.add_node("report_generator", _instrument(report_gen))

    sg.set_entry_point("research")
    sg.add_edge("research", "web_search")
    sg.add_edge("web_search", "summarization")
    sg.add_edge("summarization", "fact_check")
    sg.add_edge("fact_check", "citation")
    sg.add_edge("citation", "report_generator")
    sg.add_edge("report_generator", END)

    return sg.compile()


_GRAPH = None


def _graph():
    global _GRAPH
    if _GRAPH is None:
        _GRAPH = build_graph()
    return _GRAPH


def _as_uuid(value: str | uuid.UUID) -> uuid.UUID:
    return value if isinstance(value, uuid.UUID) else uuid.UUID(value)


async def run_session(session_id: str, query: str) -> None:
    """Execute the full agent pipeline for a session."""
    log.info("session.start", session_id=session_id)
    # Give the client up to 5s to connect its WS so they don't miss early events.
    await wait_for_subscriber(session_id, timeout=5.0)

    state: GraphState = {"session_id": session_id, "query": query}

    try:
        final = await _graph().ainvoke(state)
    except Exception as exc:
        log.exception("session.failed", session_id=session_id)
        SESSIONS_FINISHED.labels("failed").inc()
        await publish_event(
            AgentEvent(
                type=EventType.SESSION_FAILED,
                session_id=session_id,
                data={"error": str(exc)},
            )
        )
        try:
            await _mark_session(session_id, status="failed")
        except Exception:
            log.exception("session.mark_failed_failed", session_id=session_id)
        return

    report_md = (final.get("report") or "").strip()
    citations = final.get("citations") or []

    # Emit completion before persistence so the UI updates promptly even if the DB write hiccups.
    SESSIONS_FINISHED.labels("completed").inc()
    await publish_event(
        AgentEvent(
            type=EventType.SESSION_COMPLETED,
            session_id=session_id,
            data={"length": len(report_md), "citations": len(citations)},
        )
    )

    try:
        await _persist_result(session_id, report_md, citations)
    except Exception:
        log.exception("session.persist_failed", session_id=session_id)

    log.info("session.done", session_id=session_id, chars=len(report_md))


async def _persist_result(session_id: str, content: str, citations: list[dict]) -> None:
    sid = _as_uuid(session_id)
    async with SessionLocal() as db:
        row = (
            await db.execute(select(ResearchSession).where(ResearchSession.id == sid))
        ).scalar_one()
        row.status = "completed"
        row.completed_at = datetime.now(timezone.utc)
        db.add(Report(session_id=row.id, content=content or "_(empty report)_", citations=citations))
        await db.commit()


async def _mark_session(session_id: str, status: str) -> None:
    sid = _as_uuid(session_id)
    async with SessionLocal() as db:
        row = (
            await db.execute(select(ResearchSession).where(ResearchSession.id == sid))
        ).scalar_one_or_none()
        if row is None:
            return
        row.status = status
        row.completed_at = datetime.now(timezone.utc)
        await db.commit()
