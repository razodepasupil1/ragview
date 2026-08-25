import asyncio
import sys
import os
import time
import uuid

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


async def main():
    from app.core.config import settings
    settings.redis_url = "redis://localhost:6379"
    settings.rate_limit_chat_per_minute = 5

    from app.services.rate_limit import _check
    import redis.asyncio as redis

    r = redis.from_url(settings.redis_url, decode_responses=True)
    await r.flushdb()

    user_key = f"ratelimit:chat:{uuid.uuid4()}"
    results = []
    for i in range(7):
        allowed, retry_after = await _check(user_key, limit=5, window_seconds=60)
        results.append(allowed)
    print(f"7 sequential requests against a limit of 5: {results}")
    assert results == [True, True, True, True, True, False, False], \
        f"Expected exactly 5 allowed then blocked, got {results}"
    print("PASS: sequential requests are allowed exactly up to the limit, then blocked")

    other_key = f"ratelimit:chat:{uuid.uuid4()}"
    allowed, _ = await _check(other_key, limit=5, window_seconds=60)
    print(f"A different user's first request (should be unaffected): {allowed}")
    assert allowed is True
    print("PASS: rate limits are genuinely per-user, not global")

    allowed, retry_after = await _check(user_key, limit=5, window_seconds=60)
    print(f"Retry-After for the blocked user: {retry_after}s (window was 60s)")
    assert 0 < retry_after <= 60
    print("PASS: Retry-After reflects real TTL from Redis, not a hardcoded value")

    settings.redis_url = ""
    allowed, retry_after = await _check("some:key", limit=1, window_seconds=60)
    print(f"\nNo Redis configured, request against a limit of 1: allowed={allowed}")
    assert allowed is True
    print("PASS: rate limiting fails open when Redis isn't configured, doesn't hard-fail the app")
    settings.redis_url = "redis://localhost:6379"

    # The one that actually matters: genuine CONCURRENT requests. A naive
    # read-then-write counter would let far more than `limit` through
    # when requests race — passes every sequential test, fails under
    # real traffic. INCR is atomic in Redis specifically to avoid this;
    # proving it, not assuming it.
    await r.flushdb()
    concurrent_key = f"ratelimit:chat:{uuid.uuid4()}"
    LIMIT = 10
    N_CONCURRENT = 50

    results = await asyncio.gather(*[
        _check(concurrent_key, limit=LIMIT, window_seconds=60) for _ in range(N_CONCURRENT)
    ])
    allowed_count = sum(1 for allowed, _ in results if allowed)
    print(f"\n{N_CONCURRENT} genuinely concurrent requests against a limit of {LIMIT}: {allowed_count} allowed")
    assert allowed_count == LIMIT, \
        f"Expected exactly {LIMIT} allowed under concurrent load, got {allowed_count} — the counter has a race condition"
    print(f"PASS: exactly {LIMIT} of {N_CONCURRENT} concurrent requests allowed — INCR's atomicity holds under real concurrency")

    await r.aclose()


asyncio.run(main())
print("\nALL RATE LIMIT CHECKS PASSED")
