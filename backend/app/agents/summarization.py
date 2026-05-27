from openai import AsyncOpenAI

from app.agents.base import Agent, GraphState
from app.core.config import get_settings
from app.core.logging import get_logger
from app.orchestrator.events import AgentEvent, EventType
from app.websocket.manager import publish_event

log = get_logger("agent.summarization")

SYSTEM = (
    "You are a research analyst. Summarize the supplied search results into a tightly written, "
    "factual brief (max 12 sentences). Group related findings, surface concrete numbers and "
    "dates, and avoid speculation. Do not invent sources."
)


def _format_sources(results: list[dict]) -> str:
    lines = []
    for i, r in enumerate(results[:20], start=1):
        title = r.get("title") or r.get("url", "")
        url = r.get("url", "")
        snippet = (r.get("snippet") or "")[:400]
        lines.append(f"[{i}] {title}\n{url}\n{snippet}\n")
    return "\n".join(lines)


class SummarizationAgent(Agent):
    name = "summarization"
    label = "Summarization"

    def __init__(self) -> None:
        s = get_settings()
        self._client = AsyncOpenAI(api_key=s.openai_api_key)
        self._model = s.openai_chat_model

    async def run(self, state: GraphState) -> GraphState:
        session_id = state["session_id"]
        query = state["query"]
        results = state.get("search_results") or []

        await publish_event(
            AgentEvent(
                type=EventType.AGENT_STARTED,
                session_id=session_id,
                agent=self.name,
                data={"message": f"Synthesizing {len(results)} source(s)"},
            )
        )

        if not results:
            await publish_event(
                AgentEvent(
                    type=EventType.AGENT_COMPLETED,
                    session_id=session_id,
                    agent=self.name,
                    data={"message": "No sources — skipping synthesis"},
                )
            )
            return {"summary": ""}

        sources_block = _format_sources(results)
        user = (
            f"Query: {query}\n\nSources:\n{sources_block}\n\n"
            "Write the brief now."
        )

        try:
            resp = await self._client.chat.completions.create(
                model=self._model,
                messages=[
                    {"role": "system", "content": SYSTEM},
                    {"role": "user", "content": user},
                ],
                max_tokens=900,
            )
            summary = (resp.choices[0].message.content or "").strip()
        except Exception as exc:
            log.exception("summarization.failed", session_id=session_id)
            await publish_event(
                AgentEvent(
                    type=EventType.AGENT_FAILED,
                    session_id=session_id,
                    agent=self.name,
                    data={"error": str(exc)},
                )
            )
            summary = ""

        await publish_event(
            AgentEvent(
                type=EventType.AGENT_COMPLETED,
                session_id=session_id,
                agent=self.name,
                data={"message": f"Drafted brief ({len(summary)} chars)"},
            )
        )
        return {"summary": summary}
