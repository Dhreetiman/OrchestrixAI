from openai import AsyncOpenAI

from app.agents.base import Agent, GraphState
from app.core.config import get_settings
from app.core.logging import get_logger
from app.orchestrator.events import AgentEvent, EventType
from app.websocket.manager import publish_event

log = get_logger("agent.report_generator")

SYSTEM = (
    "You are a senior research writer. Using the supplied brief, fact-check results, and "
    "citations, produce a polished Markdown report that answers the user's query. Structure:\n"
    "1. A short title (H1)\n"
    "2. A one-paragraph executive summary\n"
    "3. 3-5 themed sections (H2)\n"
    "4. A 'Key findings' bulleted list\n"
    "5. A 'Sources' section listing citations as numbered links\n\n"
    "Cite sources inline using [n] referring to the numbered citation list. Never invent URLs. "
    "Mark uncertain claims explicitly."
)


def _fmt_citations(citations: list[dict]) -> str:
    return "\n".join(
        f"[{i+1}] {c.get('title','')} — {c.get('url','')}" for i, c in enumerate(citations)
    )


def _fmt_claims(claims: list[dict]) -> str:
    return "\n".join(
        f"- ({c.get('verdict','?')}) {c.get('claim','')} :: {c.get('evidence','')}"
        for c in claims[:8]
    )


class ReportGeneratorAgent(Agent):
    name = "report_generator"
    label = "Report Generator"

    def __init__(self) -> None:
        s = get_settings()
        self._client = AsyncOpenAI(api_key=s.openai_api_key)
        self._model = s.openai_chat_model
        self._max_tokens = s.session_output_token_cap

    async def run(self, state: GraphState) -> GraphState:
        session_id = state["session_id"]
        query = state["query"]
        summary = state.get("summary", "")
        claims = state.get("claims") or []
        citations = state.get("citations") or []

        await publish_event(
            AgentEvent(
                type=EventType.AGENT_STARTED,
                session_id=session_id,
                agent=self.name,
                data={"message": "Streaming the final report"},
            )
        )

        user = (
            f"User query:\n{query}\n\n"
            f"Research brief:\n{summary or '(no brief available)'}\n\n"
            f"Fact-checked claims:\n{_fmt_claims(claims) or '(none)'}\n\n"
            f"Numbered citations:\n{_fmt_citations(citations) or '(none)'}\n\n"
            "Write the report now."
        )

        chunks: list[str] = []
        try:
            stream = await self._client.chat.completions.create(
                model=self._model,
                messages=[
                    {"role": "system", "content": SYSTEM},
                    {"role": "user", "content": user},
                ],
                stream=True,
                max_tokens=self._max_tokens,
            )
            async for chunk in stream:
                delta = chunk.choices[0].delta.content if chunk.choices else None
                if not delta:
                    continue
                chunks.append(delta)
                await publish_event(
                    AgentEvent(
                        type=EventType.TOKEN,
                        session_id=session_id,
                        agent=self.name,
                        data={"text": delta},
                    )
                )
        except Exception as exc:
            log.exception("report_generator.failed", session_id=session_id)
            await publish_event(
                AgentEvent(
                    type=EventType.AGENT_FAILED,
                    session_id=session_id,
                    agent=self.name,
                    data={"error": str(exc)},
                )
            )
            raise

        report_md = "".join(chunks).strip()
        await publish_event(
            AgentEvent(
                type=EventType.AGENT_COMPLETED,
                session_id=session_id,
                agent=self.name,
                data={"message": f"{len(report_md)} chars written"},
            )
        )
        return {"report": report_md}
