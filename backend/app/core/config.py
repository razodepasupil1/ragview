from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    supabase_url: str = ""
    supabase_service_key: str = ""
    # Project Settings -> API -> JWT Settings in the Supabase dashboard.
    # See app/core/auth.py's docstring re: the asymmetric-keys alternative.
    supabase_jwt_secret: str = ""

    gemini_api_key: str = ""
    groq_api_key: str = ""
    cerebras_api_key: str = ""

    upstash_redis_rest_url: str = ""
    upstash_redis_rest_token: str = ""
    # Standard Redis connection string — redis://localhost:6379 for local
    # dev, Upstash's TCP endpoint (dashboard -> your database -> Connect)
    # in production. See app/services/cache.py for why TCP, not REST.
    redis_url: str = ""
    # Only used if you've wired up real QStash — see job_queue.py.
    # backend_public_url is where QStash calls back (e.g. your Render URL);
    # unset (the default) means BackgroundTasks is used instead.
    qstash_token: str = ""
    backend_public_url: str = ""

    # Sprint 6 — per-user, not global. Defaults are conservative starting
    # points, not measured values; tune once you have real usage data.
    rate_limit_chat_per_minute: int = 20
    rate_limit_upload_per_hour: int = 10

    max_upload_size_mb: int = 25
    chunk_size_tokens: int = 500
    chunk_overlap_tokens: int = 50
    retrieval_top_k: int = 5


settings = Settings()
