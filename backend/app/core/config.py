from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    supabase_url: str = ""
    supabase_service_key: str = ""

    gemini_api_key: str = ""
    groq_api_key: str = ""
    cerebras_api_key: str = ""


    upstash_redis_rest_url: str = ""
    upstash_redis_rest_token: str = ""

    max_upload_size_mb: int = 25
    chunk_size_tokens: int = 500
    chunk_overlap_tokens: int = 50
    retrieval_top_k: int = 5


settings = Settings()
