import asyncio

from tavily import TavilyClient

from app.agents.base import Agent, GraphState
from app.core.config import get_settings
from app.core.logging import get_logger
from app.orchestrator.events import AgentEvent, EventType
from app.rag import qdrant_store
from app.rag.embeddings import Embedder
from app.websocket.manager import publish_event

log = get_logger("agent.web_search")


class WebSearchAgent(Agent):
    """Searches the web (Tavily) and the per-session RAG store, merging both into search_results."""

    name = "web_search"
    label = "Web Search"

    def __init__(self) -> None:
        s = get_settings()
        self._client = TavilyClient(api_key=s.tavily_api_key) if s.tavily_api_key else None
        self._embedder = Embedder()

    async def run(self, state: GraphState) -> GraphState:
        session_id = state["session_id"]
        plan = state.get("plan") or [state["query"]]

        await publish_event(
            AgentEvent(
                type=EventType.AGENT_STARTED,
                session_id=session_id,
                agent=self.name,
                data={"message": f"Searching {len(plan)} angle(s) + local docs"},
            )
        )

        web_results = await self._web_search(plan, session_id)
        rag_results = await self._rag_retrieve(session_id, plan)

        all_results = web_results + rag_results
        # de-duplicate web results by URL; rag results have unique source pseudo-URLs already
        seen: set[str] = set()
        deduped: list[dict] = []
        for r in all_results:
            key = r.get("url") or f"doc:{r.get('document_id')}:{r.get('chunk_index')}"
            if key in seen:
                continue
            seen.add(key)
            deduped.append(r)

        await publish_event(
            AgentEvent(
                type=EventType.AGENT_COMPLETED,
                session_id=session_id,
                agent=self.name,
                data={
                    "message": (
                        f"{len(web_results)} web + {len(rag_results)} doc chunk(s) "
                        f"= {len(deduped)} unique"
                    )
                },
            )
        )
        return {"search_results": deduped}

    async def _web_search(self, plan: list[str], session_id: str) -> list[dict]:
        if self._client is None:
            return []
        out: list[dict] = []
        try:
            for q in plan:
                resp = await asyncio.to_thread(
                    self._client.search, query=q, max_results=4, search_depth="basic"
                )
                for r in resp.get("results", []):
                    out.append(
                        {
                            "kind": "web",
                            "query": q,
                            "title": r.get("title") or r.get("url", ""),
                            "url": r.get("url", ""),
                            "snippet": r.get("content", ""),
                            "score": r.get("score"),
                        }
                    )
        except Exception as exc:
            log.exception("web_search.tavily_failed", session_id=session_id)
            await publish_event(
                AgentEvent(
                    type=EventType.AGENT_PROGRESS,
                    session_id=session_id,
                    agent=self.name,
                    data={"message": f"Tavily error (continuing): {exc}"},
                )
            )
        return out

    async def _rag_retrieve(self, session_id: str, plan: list[str]) -> list[dict]:
        try:
            embeddings = await self._embedder.embed(plan)
        except Exception:
            log.exception("rag.embed_failed", session_id=session_id)
            return []

        seen_chunks: set[str] = set()
        merged: list[dict] = []
        for q, vec in zip(plan, embeddings, strict=True):
            try:
                hits = await qdrant_store.query(session_id, vec, top_k=4)
            except Exception:
                log.exception("rag.query_failed", session_id=session_id)
                continue
            for h in hits:
                key = f"{h.get('document_id')}::{h.get('chunk_index')}"
                if key in seen_chunks:
                    continue
                seen_chunks.add(key)
                merged.append(
                    {
                        "kind": "doc",
                        "query": q,
                        "title": h.get("title") or "Document",
                        "url": h.get("source") or "",
                        "snippet": h.get("text", ""),
                        "score": h.get("score"),
                        "document_id": h.get("document_id"),
                        "chunk_index": h.get("chunk_index"),
                    }
                )
        return merged
