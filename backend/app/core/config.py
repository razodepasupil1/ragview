from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql://localhost/ragview"
    redis_url: str = "redis://localhost:6379"

    jwt_secret: str = "change-me-for-local-development"
    jwt_algorithm: str = "HS256"
    jwt_access_token_minutes: int = 60 * 24

    groq_api_key: str = ""
    groq_base_url: str = "https://api.groq.com/openai/v1"
    groq_model: str = "openai/gpt-oss-120b"

    max_upload_size_mb: int = 25
    chunk_size_tokens: int = 500
    chunk_overlap_tokens: int = 50
    retrieval_top_k: int = 5
    embedding_dimension: int = 384

    rate_limit_chat_per_minute: int = 20
    rate_limit_upload_per_hour: int = 10
    qstash_token: str = ""
    backend_public_url: str = ""

    cors_origins: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]


settings = Settings()
