# OrchestrixAI

A full-stack Multi-Agent Research Assistant: autonomous AI agents that perform topic research,
web search, summarization, fact-checking, and citation-aware report generation, with a real-time
streaming workspace UI.

See [`multi_agent_research_assistant_fullstack.md`](multi_agent_research_assistant_fullstack.md)
for the full product spec.

## Stack

- **Frontend:** Next.js 15, TypeScript, TailwindCSS, Zustand, React Query
- **Backend:** FastAPI, async Python, WebSockets, LangGraph, LangChain, OpenAI
- **Data:** PostgreSQL, Redis, Qdrant
- **Infra:** Docker Compose (NGINX + Prometheus + Grafana added in Phase 5)

## Status

**Phase 0 (Foundations) complete.** Backend exposes `/health`; frontend renders a landing page;
Postgres, Redis, and Qdrant come up via Docker Compose. Phases 1–5 (single-agent streaming,
multi-agent orchestration, RAG, dashboard/reports, production hardening) are next.

## Prerequisites

- Docker Desktop (or Docker Engine + Compose v2)
- OpenAI API key
- Tavily API key (free tier at <https://tavily.com>)

## Quickstart

```bash
# 1. Configure env
cp .env.example .env
# edit .env and fill in OPENAI_API_KEY and TAVILY_API_KEY

# 2. Build and start the stack
docker compose -f infra/docker-compose.yml up --build

# 3. Verify
curl http://localhost:8000/health   # -> {"status":"ok"}
open http://localhost:3000          # Next.js landing page
```

## Services

| Service   | URL                       | Notes                                |
| --------- | ------------------------- | ------------------------------------ |
| frontend  | http://localhost:3000     | Next.js dev server                   |
| backend   | http://localhost:8000     | FastAPI; OpenAPI at `/docs`          |
| postgres  | localhost:5432            | user/pass/db: `orchestrix`           |
| redis     | localhost:6379            |                                      |
| qdrant    | http://localhost:6333     | Dashboard at `/dashboard`            |

## Repository layout

```
backend/   FastAPI app, agents, orchestrator, RAG, db
frontend/  Next.js app router, components, Zustand store
infra/     docker-compose.yml, nginx/, prometheus/
```

## License

MIT — see [LICENSE](LICENSE).


