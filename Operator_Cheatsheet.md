# OrchestrixAI — Operator Cheatsheet

All commands assume your current working directory is the repo root
(`/Users/dhreetimanprasad/Documents/Personal/OrchestrixAI`).

---

## Prerequisites

- Docker Desktop running (whale icon in the menu bar)
- `.env` file present at the repo root (`cp .env.example .env` and fill the keys)

Required keys in `.env`:

| Variable             | Purpose                              | Where to get it                                              |
| -------------------- | ------------------------------------ | ------------------------------------------------------------ |
| `OPENAI_API_KEY`     | LLM chat + embeddings                | <https://platform.openai.com/api-keys>                       |
| `TAVILY_API_KEY`     | Web Search agent                     | <https://tavily.com>                                         |
| `JWT_SECRET`         | Auth token signing                   | Generate: `python3 -c "import secrets; print(secrets.token_urlsafe(48))"` |

---

## Daily start / stop

### Dev mode (services published directly on host ports)
```bash
# Start everything (foreground, logs visible)
docker compose -f infra/docker-compose.yml up --build

# Or in the background:
docker compose -f infra/docker-compose.yml up -d --build

# Stop and remove containers (volumes/data are kept):
docker compose -f infra/docker-compose.yml down
```

| Service   | URL                       |
| --------- | ------------------------- |
| Frontend  | <http://localhost:3000>   |
| Backend   | <http://localhost:8000>   |
| API docs  | <http://localhost:8000/docs> |
| Postgres  | localhost:5432            |
| Redis     | localhost:6379            |
| Qdrant UI | <http://localhost:6333/dashboard> |

### Prod mode (everything behind nginx, plus Prometheus + Grafana)
```bash
docker compose -f infra/docker-compose.yml -f infra/docker-compose.prod.yml up -d --build

# Stop:
docker compose -f infra/docker-compose.yml -f infra/docker-compose.prod.yml down
```

| Service        | URL                       |
| -------------- | ------------------------- |
| App (nginx)    | <http://localhost>        |
| API (nginx)    | <http://localhost/api/...> |
| WebSocket      | ws://localhost/ws/&lt;id&gt; |
| Prometheus     | <http://localhost:9090>   |
| Grafana        | <http://localhost:3001>   |
| Grafana dash   | <http://localhost:3001/d/orchestrix-overview> |

Grafana login: `admin` / `admin` (or browse anonymously as Viewer).

---

## Restart individual services

```bash
# Pick up code changes without a full rebuild (uvicorn / next dev hot-reload):
docker compose -f infra/docker-compose.yml restart backend
docker compose -f infra/docker-compose.yml restart frontend
docker compose -f infra/docker-compose.yml restart nginx

# Force a full image rebuild (after dep changes in pyproject.toml or package.json):
docker compose -f infra/docker-compose.yml up -d --build backend
docker compose -f infra/docker-compose.yml up -d --build frontend
```

---

## Healthchecks & status

```bash
# Live container state:
docker compose -f infra/docker-compose.yml ps

# Direct API healthcheck:
curl http://localhost:8000/health        # → {"status":"ok"}

# Through nginx (prod overlay):
curl http://localhost/health
```

---

## Logs

```bash
# All services, follow:
docker compose -f infra/docker-compose.yml logs -f

# One service, last 100 lines:
docker compose -f infra/docker-compose.yml logs --tail 100 backend
docker compose -f infra/docker-compose.yml logs --tail 100 frontend
docker compose -f infra/docker-compose.yml logs --tail 100 nginx

# Filter for errors:
docker compose -f infra/docker-compose.yml logs --tail 200 backend | grep -iE "error|exception|traceback"
```

---

## Database

### Connect to Postgres
```bash
docker compose -f infra/docker-compose.yml exec postgres \
  psql -U orchestrix -d orchestrix
```

### Useful queries
```sql
\dt                                                       -- list tables
SELECT email, created_at FROM users ORDER BY created_at;  -- list users
SELECT status, count(*) FROM research_sessions GROUP BY status;
SELECT id, query, status, created_at FROM research_sessions
  ORDER BY created_at DESC LIMIT 10;
```

### Reset all data (DANGER — drops volumes)
```bash
docker compose -f infra/docker-compose.yml down -v
docker compose -f infra/docker-compose.yml up --build
```

---

## Auth (manual smoke test via curl)

```bash
# Register
TOKEN=$(curl -s -X POST http://localhost:8000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"me@example.com","password":"hunter22-secure"}' \
  | python3 -c "import sys,json;print(json.load(sys.stdin)['access_token'])")
echo "Token: ${TOKEN:0:32}..."

# Verify
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:8000/auth/me | python3 -m json.tool

# Login (when you already have an account)
TOKEN=$(curl -s -X POST http://localhost:8000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"me@example.com","password":"hunter22-secure"}' \
  | python3 -c "import sys,json;print(json.load(sys.stdin)['access_token'])")
```

## Run a research session via API

```bash
# Create a session and run
SID=$(curl -s -X POST http://localhost:8000/research/sessions \
  -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" \
  -d '{}' | python3 -c "import sys,json;print(json.load(sys.stdin)['session_id'])")

curl -s -X POST http://localhost:8000/research \
  -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" \
  -d "{\"session_id\":\"$SID\",\"query\":\"What is RAG?\"}"

# Poll until done
curl -s -H "Authorization: Bearer $TOKEN" "http://localhost:8000/research/$SID"

# Read final report
curl -s -H "Authorization: Bearer $TOKEN" "http://localhost:8000/reports/$SID" \
  | python3 -m json.tool

# Download PDF
curl -s -H "Authorization: Bearer $TOKEN" -o report.pdf \
  "http://localhost:8000/reports/$SID/pdf"
```

---

## Document ingestion via API

```bash
# Text
curl -s -X POST "http://localhost:8000/research/$SID/documents/text" \
  -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" \
  -d '{"title":"Notes","text":"Long article text here…"}'

# URL
curl -s -X POST "http://localhost:8000/research/$SID/documents/url" \
  -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" \
  -d '{"url":"https://example.com/article"}'

# PDF (multipart)
curl -s -X POST "http://localhost:8000/research/$SID/documents/pdf" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@/path/to/file.pdf"

# List + delete
curl -s -H "Authorization: Bearer $TOKEN" "http://localhost:8000/research/$SID/documents"
curl -s -X DELETE -H "Authorization: Bearer $TOKEN" \
  "http://localhost:8000/research/$SID/documents/$DOC_ID"
```

---

## Observability (prod overlay only)

```bash
# Prometheus targets (should show backend → up)
curl -s http://localhost:9090/api/v1/targets \
  | python3 -c "import sys,json; d=json.load(sys.stdin); [print(t['scrapePool'],'->',t['health']) for t in d['data']['activeTargets']]"

# Sample queries
curl -s -G http://localhost:9090/api/v1/query \
  --data-urlencode 'query=sum by (agent) (orchestrix_agent_runs_total)' \
  | python3 -m json.tool

# Raw Prometheus metrics (proxied via backend)
curl -s http://localhost:8000/metrics | grep orchestrix_ | head
```

---

## Troubleshooting

### "Failed to fetch" in the UI
- Backend container is probably down or unhealthy.
- Check: `docker compose -f infra/docker-compose.yml ps` and look at the backend logs.
- Quick fix: `docker compose -f infra/docker-compose.yml restart backend`

### Port already in use (e.g. `:3000: bind: address already in use`)
- A local `next dev` or another container is holding the port.
- Find it: `lsof -nP -iTCP:3000 -sTCP:LISTEN`
- Kill it: `kill -9 <PID>`

### Backend crash loop after a code change
- Tail the logs: `docker compose -f infra/docker-compose.yml logs --tail 60 backend`
- Common cause: import error or missing dep. After changing `backend/pyproject.toml`, you must rebuild:
  `docker compose -f infra/docker-compose.yml up -d --build backend`

### Docker daemon socket missing
- Docker Desktop has been quit or paused.
- Relaunch: `open -a Docker` and wait ~15s for the whale icon to settle.

### Existing draft sessions cluttering the DB
```sql
-- inside psql:
DELETE FROM research_sessions WHERE status='draft' AND created_at < NOW() - INTERVAL '1 day';
```

---

## Where things live

```
backend/   FastAPI app, agents, orchestrator, RAG, PDF render, auth
frontend/  Next.js 15 app router, Tailwind, Zustand, Framer Motion
infra/
  ├── docker-compose.yml          dev base
  ├── docker-compose.prod.yml     prod overlay (nginx + Prometheus + Grafana)
  ├── nginx/nginx.conf            reverse proxy + rate limiting
  ├── prometheus/prometheus.yml   scrape config
  └── grafana/                    datasource + dashboard provisioning
```
