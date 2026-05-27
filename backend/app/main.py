from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes_auth import router as auth_router
from app.api.routes_documents import router as documents_router
from app.api.routes_health import router as health_router
from app.api.routes_reports import router as reports_router
from app.api.routes_research import router as research_router
from app.api.routes_stats import router as stats_router
from app.core.config import get_settings
from app.core.logging import configure_logging, get_logger
from app.core.metrics import install_metrics
from app.core.middleware import install_request_id
from app.core.rate_limit import install_rate_limiter
from app.db.models import init_models
from app.websocket.routes import router as ws_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    configure_logging()
    log = get_logger("app.lifespan")
    settings = get_settings()
    log.info("startup", env=settings.environment, app=settings.app_name)
    await init_models()
    log.info("db.ready")
    yield
    log.info("shutdown")


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title=settings.app_name, lifespan=lifespan)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    install_request_id(app)
    install_rate_limiter(app)
    install_metrics(app)

    app.include_router(health_router)
    app.include_router(auth_router)
    app.include_router(research_router)
    app.include_router(reports_router)
    app.include_router(documents_router)
    app.include_router(stats_router)
    app.include_router(ws_router)
    return app


app = create_app()
