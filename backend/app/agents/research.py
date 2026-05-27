import json

from openai import AsyncOpenAI

from app.agents.base import Agent, GraphState
from app.core.config import get_settings
from app.core.logging import get_logger
from app.orchestrator.events import AgentEvent, EventType
from app.websocket.manager import publish_event

log = get_logger("agent.research")

SYSTEM = (
    "You are a research planner. Given a user query, output a JSON object with a single key "
    '"subqueries" whose value is an array of 3-5 short, specific web-searchable strings that '
    "together cover the most useful angles on the query. Return ONLY the JSON object."
)


class ResearchAgent(Agent):
    name = "research"
    label = "Research Planner"

    def __init__(self) -> None:
        s = get_settings()
        self._client = AsyncOpenAI(api_key=s.openai_api_key)
        self._model = s.openai_chat_model

    async def run(self, state: GraphState) -> GraphState:
        session_id = state["session_id"]
        query = state["query"]
        await publish_event(
            AgentEvent(
                type=EventType.AGENT_STARTED,
                session_id=session_id,
                agent=self.name,
                data={"message": "Decomposing the query into sub-searches"},
            )
        )
        try:
            resp = await self._client.chat.completions.create(
                model=self._model,
                messages=[
                    {"role": "system", "content": SYSTEM},
                    {"role": "user", "content": query},
                ],
                response_format={"type": "json_object"},
                max_tokens=300,
            )
            payload = json.loads(resp.choices[0].message.content or "{}")
            sub = payload.get("subqueries") or [query]
            sub = [s.strip() for s in sub if isinstance(s, str) and s.strip()][:5] or [query]
        except Exception as exc:
            log.exception("research.failed", session_id=session_id)
            await publish_event(
                AgentEvent(
                    type=EventType.AGENT_FAILED,
                    session_id=session_id,
                    agent=self.name,
                    data={"error": str(exc)},
                )
            )
            # Fall back to using the raw query
            sub = [query]

        await publish_event(
            AgentEvent(
                type=EventType.AGENT_COMPLETED,
                session_id=session_id,
                agent=self.name,
                data={"message": f"Planned {len(sub)} sub-search(es)", "subqueries": sub},
            )
        )
        return {"plan": sub}
