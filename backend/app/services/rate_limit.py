
from fastapi import Depends, HTTPException

from app.core.auth import get_current_user_id
from app.core.config import settings

async def _check(key: str, limit: int, window_seconds: int) -> tuple[bool, int]:
    from app.services.cache import _get_client
    client = _get_client()
    if client is None:
        return True, 0
    try:
        count = await client.incr(key)
        ttl = await client.ttl(key)
        if ttl < 0:  # -1 = no expiry (stuck key), -2 = missing
            await client.expire(key, window_seconds)
            ttl = window_seconds
        return count <= limit, ttl
    except Exception:
        return True, 0 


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
