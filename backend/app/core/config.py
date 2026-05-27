from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "OrchestrixAI"
    environment: str = "development"
    log_level: str = "INFO"

    openai_api_key: str = ""
    openai_chat_model: str = "gpt-4o-mini"
    openai_embedding_model: str = "text-embedding-3-small"

    tavily_api_key: str = ""

    database_url: str = "postgresql+asyncpg://orchestrix:orchestrix@postgres:5432/orchestrix"
    redis_url: str = "redis://redis:6379/0"
    qdrant_url: str = "http://qdrant:6333"

    cors_origins: list[str] = ["http://localhost:3000"]

    session_input_token_cap: int = 30_000
    session_output_token_cap: int = 8_000

    jwt_secret: str = "change-me-in-prod-please"
    jwt_algorithm: str = "HS256"
    jwt_expires_minutes: int = 60 * 24 * 7  # 1 week


@lru_cache
def get_settings() -> Settings:
    return Settings()
