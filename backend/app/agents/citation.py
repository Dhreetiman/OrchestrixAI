from app.agents.base import Agent, GraphState
from app.core.logging import get_logger
from app.orchestrator.events import AgentEvent, EventType
from app.websocket.manager import publish_event

log = get_logger("agent.citation")


class CitationAgent(Agent):
    """Selects and ranks source citations from the search results."""

    name = "citation"
    label = "Citation"

    async def run(self, state: GraphState) -> GraphState:
        session_id = state["session_id"]
        results = state.get("search_results") or []

        await publish_event(
            AgentEvent(
                type=EventType.AGENT_STARTED,
                session_id=session_id,
                agent=self.name,
                data={"message": "Selecting citation set"},
            )
        )

        # Rank by Tavily score when available; cap at 8
        ranked = sorted(
            results,
            key=lambda r: (r.get("score") if isinstance(r.get("score"), (int, float)) else 0),
            reverse=True,
        )

        citations = []
        for r in ranked[:8]:
            if not r.get("url"):
                continue
            snippet = (r.get("snippet") or "").strip()
            if len(snippet) > 220:
                snippet = snippet[:217].rstrip() + "…"
            citations.append(
                {
                    "url": r["url"],
                    "title": r.get("title") or r["url"],
                    "snippet": snippet,
                }
            )

        await publish_event(
            AgentEvent(
                type=EventType.AGENT_COMPLETED,
                session_id=session_id,
                agent=self.name,
                data={
                    "message": f"{len(citations)} citation(s)",
                    "citations": citations,
                },
            )
        )
        return {"citations": citations}
