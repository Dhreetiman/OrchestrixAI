import time

from fastapi import FastAPI, Request, Response
from prometheus_client import (
    CONTENT_TYPE_LATEST,
    CollectorRegistry,
    Counter,
    Histogram,
    generate_latest,
    multiprocess,
)


REGISTRY = CollectorRegistry()

# Allow gunicorn/uvicorn workers via prometheus_multiproc_dir if set.
try:
    multiprocess.MultiProcessCollector(REGISTRY)
except Exception:
    pass


HTTP_REQUESTS = Counter(
    "orchestrix_http_requests_total",
    "HTTP requests by method, route, and status code.",
    ["method", "route", "status"],
    registry=REGISTRY,
)

HTTP_LATENCY = Histogram(
    "orchestrix_http_request_duration_seconds",
    "HTTP request latency in seconds.",
    ["method", "route"],
    buckets=(0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60, 120),
    registry=REGISTRY,
)

AGENT_RUNS = Counter(
    "orchestrix_agent_runs_total",
    "Agent runs by name and outcome.",
    ["agent", "outcome"],
    registry=REGISTRY,
)

AGENT_LATENCY = Histogram(
    "orchestrix_agent_duration_seconds",
    "Agent execution duration in seconds.",
    ["agent"],
    buckets=(0.1, 0.5, 1, 2.5, 5, 10, 20, 40, 80, 160),
    registry=REGISTRY,
)

SESSIONS_STARTED = Counter(
    "orchestrix_sessions_started_total",
    "Research sessions started.",
    registry=REGISTRY,
)

SESSIONS_FINISHED = Counter(
    "orchestrix_sessions_finished_total",
    "Research sessions finished, by outcome.",
    ["outcome"],
    registry=REGISTRY,
)

DOCUMENTS_INGESTED = Counter(
    "orchestrix_documents_ingested_total",
    "Documents ingested into the RAG store, by kind.",
    ["kind"],
    registry=REGISTRY,
)


def install_metrics(app: FastAPI) -> None:
    @app.middleware("http")
    async def _record_metrics(request: Request, call_next):
        # Don't recurse on the /metrics endpoint itself.
        if request.url.path == "/metrics":
            return await call_next(request)
        route_template = _route_template(request)
        start = time.perf_counter()
        try:
            response: Response = await call_next(request)
            status = response.status_code
        except Exception:
            HTTP_REQUESTS.labels(request.method, route_template, "500").inc()
            HTTP_LATENCY.labels(request.method, route_template).observe(
                time.perf_counter() - start
            )
            raise
        HTTP_REQUESTS.labels(request.method, route_template, str(status)).inc()
        HTTP_LATENCY.labels(request.method, route_template).observe(
            time.perf_counter() - start
        )
        return response

    @app.get("/metrics", include_in_schema=False)
    async def metrics() -> Response:
        return Response(generate_latest(REGISTRY), media_type=CONTENT_TYPE_LATEST)


def _route_template(request: Request) -> str:
    """Return the route template (with `{id}` placeholders), not the literal path.

    This keeps Prometheus cardinality bounded.
    """
    route = request.scope.get("route")
    if route is not None:
        path = getattr(route, "path", None)
        if path:
            return path
    return request.url.path
