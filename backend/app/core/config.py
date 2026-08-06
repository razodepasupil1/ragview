from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """
    All config in one place instead of scattered os.getenv() calls —
    fails fast at startup if something's missing, rather than at the
    first request that happens to need it.
    """

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Supabase
    supabase_url: str = ""
    supabase_service_key: str = ""

    # Free-tier LLM providers, tried in this order — see services/llm_router.py
    gemini_api_key: str = ""
    groq_api_key: str = ""
    cerebras_api_key: str = ""

    # Upstash
    upstash_redis_rest_url: str = ""
    upstash_redis_rest_token: str = ""

    max_upload_size_mb: int = 25


settings = Settings()
