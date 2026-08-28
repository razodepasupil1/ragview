
import hashlib
import json

import redis.asyncio as redis

from app.core.config import settings

_TTL_SECONDS = 60 * 60 * 24 * 7  # a week — long enough to catch repeat questions
# across a study session or several, short enough that a later document
# re-upload / correction doesn't leave a stale answer cached indefinitely.

_client: redis.Redis | None = None


def _get_client() -> redis.Redis | None:
    global _client
    if not settings.redis_url:
        return None
    if _client is None:
        _client = redis.from_url(settings.redis_url, decode_responses=True)
    return _client


def _cache_key(document_id: str, question: str) -> str:
    # Normalized before hashing so "What is X?" and "what is x?" share a
    # cache entry — real users don't phrase repeat questions identically.
    normalized = " ".join(question.strip().lower().split())
    digest = hashlib.sha256(normalized.encode()).hexdigest()[:16]
    return f"chat:{document_id}:{digest}"


async def get_cached_answer(document_id: str, question: str) -> dict | None:
    client = _get_client()
    if client is None:
        return None
    raw = await client.get(_cache_key(document_id, question))
    return json.loads(raw) if raw else None


async def set_cached_answer(document_id: str, question: str, answer: dict) -> None:
    client = _get_client()
    if client is None:
        return
    await client.set(_cache_key(document_id, question), json.dumps(answer), ex=_TTL_SECONDS)
