"""
Caches full chat answers, keyed on (document_id, normalized question).
A repeat question against the same document — extremely common, since a
lecture deck gets asked near-identical things by near-identical
phrasing — returns instantly from cache instead of burning another call
against the free-tier LLM/embedding budget.

Uses the standard Redis wire protocol (redis-py) rather than Upstash's
REST-only SDK, on purpose: Upstash Redis supports both, but only the
standard protocol can also be pointed at a plain local Redis for
development and testing. Same client, same code, two different
connection strings — `redis://localhost:6379` locally, Upstash's TCP
endpoint (from their dashboard) in production. The REST SDK would have
worked in production but been untestable here.
"""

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
