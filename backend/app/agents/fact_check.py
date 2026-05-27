import json

from openai import AsyncOpenAI

from app.agents.base import Agent, GraphState
from app.core.config import get_settings
from app.core.logging import get_logger
from app.orchestrator.events import AgentEvent, EventType
from app.websocket.manager import publish_event

log = get_logger("agent.fact_check")

SYSTEM = (
    "You are a fact-checking analyst. From the supplied brief, extract up to 5 specific factual "
    "claims (numbers, dates, named entities, causal statements). For each, judge whether the "
    "supplied sources actually support it. Return a JSON object: "
    '{"claims": [{"claim": "...", "verdict": "supported|partial|unsupported", "evidence": "short string"}]}'
)


def _format_sources(results: list[dict]) -> str:
    lines = []
    for i, r in enumerate(results[:20], start=1):
        title = r.get("title") or r.get("url", "")
        snippet = (r.get("snippet") or "")[:300]
        lines.append(f"[{i}] {title} :: {snippet}")
    return "\n".join(lines)


class FactCheckAgent(Agent):
    name = "fact_check"
    label = "Fact-Check"

    def __init__(self) -> None:
        s = get_settings()
        self._client = AsyncOpenAI(api_key=s.openai_api_key)
        self._model = s.openai_chat_model

    async def run(self, state: GraphState) -> GraphState:
        session_id = state["session_id"]
        summary = state.get("summary", "")
        results = state.get("search_results") or []

        await publish_event(
            AgentEvent(
                type=EventType.AGENT_STARTED,
                session_id=session_id,
                agent=self.name,
                data={"message": "Extracting and verifying claims"},
            )
        )

        if not summary or not results:
            await publish_event(
                AgentEvent(
                    type=EventType.AGENT_COMPLETED,
                    session_id=session_id,
                    agent=self.name,
                    data={"message": "Insufficient input — skipping"},
                )
            )
            return {"claims": []}

        user = (
            f"Brief:\n{summary}\n\nSources:\n{_format_sources(results)}\n\n"
            "Return the JSON now."
        )

        try:
            resp = await self._client.chat.completions.create(
                model=self._model,
                messages=[
                    {"role": "system", "content": SYSTEM},
                    {"role": "user", "content": user},
                ],
                response_format={"type": "json_object"},
                max_tokens=700,
            )
            payload = json.loads(resp.choices[0].message.content or "{}")
            claims = payload.get("claims") or []
            if not isinstance(claims, list):
                claims = []
        except Exception as exc:
            log.exception("fact_check.failed", session_id=session_id)
            await publish_event(
                AgentEvent(
                    type=EventType.AGENT_FAILED,
                    session_id=session_id,
                    agent=self.name,
                    data={"error": str(exc)},
                )
            )
            claims = []

        supported = sum(1 for c in claims if c.get("verdict") == "supported")
        await publish_event(
            AgentEvent(
                type=EventType.AGENT_COMPLETED,
                session_id=session_id,
                agent=self.name,
                data={"message": f"Checked {len(claims)} claim(s) — {supported} supported"},
            )
        )
        return {"claims": claims}
