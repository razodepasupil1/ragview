"""
Per-user rate limiting on the endpoints that actually cost something —
chat (LLM calls) and upload (embedding compute). Without this, one
person leaving a tab open hammering /chat/stream can burn through the
free-tier daily quota for every other user of the app; the multi-
provider fallback (llm_router.py) helps you survive a rate limit once
you hit it, but doesn't stop one user from being the reason you hit it.

Fixed-window counter (Redis INCR + EXPIRE), not a sliding window or
token bucket — the known trade-off is a burst right at a window
boundary can let through close to 2x the nominal limit. Stated plainly
rather than glossed over: for protecting a solo/small-scale free-tier
project from accidental abuse, that imprecision doesn't matter; it
would for a billing-accurate API gateway, which this isn't.

Limits are read from `settings` inside the dependency at request time,
not captured as a static value when the route is defined — otherwise a
config change (or a test overriding settings) wouldn't take effect
without restarting the process.
"""

from fastapi import Depends, HTTPException

from app.core.auth import get_current_user_id
from app.core.config import settings


async def _check(key: str, limit: int, window_seconds: int) -> tuple[bool, int]:
    """Returns (allowed, seconds_until_reset)."""
    from app.services.cache import _get_client  # reuses the same Redis connection as the answer cache

    client = _get_client()
    if client is None:
        return True, 0  # no Redis configured — fail open, don't block the app over an optional feature

    count = await client.incr(key)
    if count == 1:
        await client.expire(key, window_seconds)
        return True, window_seconds

    ttl = await client.ttl(key)
    return count <= limit, max(ttl, 0)


async def chat_rate_limit(user_id: str = Depends(get_current_user_id)) -> str:
    key = f"ratelimit:chat:{user_id}"
    allowed, retry_after = await _check(key, settings.rate_limit_chat_per_minute, 60)
    if not allowed:
        raise HTTPException(
            429,
            detail=f"Rate limit exceeded: {settings.rate_limit_chat_per_minute} chat requests per minute.",
            headers={"Retry-After": str(retry_after)},
        )
    return user_id


async def upload_rate_limit(user_id: str = Depends(get_current_user_id)) -> str:
    key = f"ratelimit:upload:{user_id}"
    allowed, retry_after = await _check(key, settings.rate_limit_upload_per_hour, 3600)
    if not allowed:
        raise HTTPException(
            429,
            detail=f"Rate limit exceeded: {settings.rate_limit_upload_per_hour} uploads per hour.",
            headers={"Retry-After": str(retry_after)},
        )
    return user_id
