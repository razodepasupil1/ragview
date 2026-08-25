"""
What this proves: how the real app code (auth verification, rate
limiting, caching, response serialization) behaves under genuine
concurrent load — dozens of simultaneous requests via asyncio, through
real ASGI request/response handling (httpx's ASGITransport, not a
plain function call).

What this does NOT prove: real network latency, a real separate OS
process under load, or anything about Supabase/LLM provider behavior
under load — this sandbox has no real Supabase project, and spinning up
uvicorn as a genuinely separate subprocess would just 500 immediately on
missing real credentials rather than testing anything meaningful. The
mocks below are the same ones used throughout this codebase's test
suite, not something invented for this file specifically.
"""

import asyncio
import sys
import os
import time
import uuid
from unittest.mock import patch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import httpx
import jwt as pyjwt


TEST_SECRET = "test-secret-that-is-at-least-32-characters-long-for-hs256"


def make_jwt(user_id: str) -> str:
    now = int(time.time())
    return pyjwt.encode(
        {"sub": user_id, "aud": "authenticated", "role": "authenticated", "exp": now + 3600, "iat": now},
        TEST_SECRET, algorithm="HS256",
    )


def pg_get_document(document_id, owner_id):
    return {"id": document_id, "file_name": "load_test.pdf", "format": "pdf", "status": "ready", "page_count": 1, "created_at": "2026-01-01T00:00:00Z"}


def pg_similarity_search(query_embedding, document_id, top_k):
    return [{"id": "chunk-1", "content": "Load test content.", "page_number": 1, "similarity": 0.9}]


async def fake_chat_completion(messages, temperature=0.3, response_format=None):
    return {"content": "Answer for load test.\nSOURCES: 1", "provider": "load-test-fake"}


async def main():
    from app.core.config import settings
    settings.supabase_jwt_secret = TEST_SECRET
    settings.redis_url = "redis://localhost:6379"
    settings.rate_limit_chat_per_minute = 20

    from app.services import embeddings, vector_store, llm_router

    import redis.asyncio as redis
    r = redis.from_url(settings.redis_url, decode_responses=True)
    await r.flushdb()
    await r.aclose()

    document_id = str(uuid.uuid4())
    user_id = str(uuid.uuid4())
    jwt_token = make_jwt(user_id)

    with patch.object(embeddings, "embed_query", return_value=[0.1] * 384), \
         patch.object(vector_store, "get_document", pg_get_document), \
         patch.object(vector_store, "similarity_search", pg_similarity_search), \
         patch.object(llm_router, "chat_completion", fake_chat_completion):

        from app.main import app

        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://loadtest") as client:

            r1 = await client.post(
                "/chat", json={"document_id": document_id, "question": "warmup"},
                headers={"Authorization": f"Bearer {jwt_token}"},
            )
            print(f"Warm-up request: {r1.status_code} {r1.json() if r1.status_code == 200 else r1.text}")
            assert r1.status_code == 200, "Setup is broken — fix before trusting the load test below"

            N = 200
            start = time.perf_counter()
            results = await asyncio.gather(*[client.get("/health") for _ in range(N)])
            elapsed = time.perf_counter() - start
            statuses = [r.status_code for r in results]
            print(f"\n[/health] {N} concurrent requests in {elapsed:.2f}s "
                  f"({N/elapsed:.0f} req/s) — status codes: {set(statuses)}")
            assert all(s == 200 for s in statuses)
            print("PASS: /health handles 200 concurrent requests with no errors")

            await redis.from_url(settings.redis_url, decode_responses=True).flushdb()
            N = 15
            start = time.perf_counter()
            results = await asyncio.gather(*[
                client.post(
                    "/chat", json={"document_id": document_id, "question": f"question number {i}"},
                    headers={"Authorization": f"Bearer {jwt_token}"},
                ) for i in range(N)
            ])
            elapsed = time.perf_counter() - start
            statuses = [r.status_code for r in results]
            print(f"\n[/chat] {N} concurrent distinct questions in {elapsed:.2f}s — status codes: {statuses}")
            assert all(s == 200 for s in statuses), f"Expected all 200s under the rate limit, got {statuses}"
            print(f"PASS: {N} concurrent chat requests under the rate limit all succeed, {N/elapsed:.1f} req/s")

            r_flush = redis.from_url(settings.redis_url, decode_responses=True)
            await r_flush.flushdb()
            await r_flush.aclose()

            N = 40
            results = await asyncio.gather(*[
                client.post(
                    "/chat", json={"document_id": document_id, "question": f"burst question {i}"},
                    headers={"Authorization": f"Bearer {jwt_token}"},
                ) for i in range(N)
            ])
            statuses = [r.status_code for r in results]
            ok_count = statuses.count(200)
            limited_count = statuses.count(429)
            print(f"\n[/chat] {N} concurrent requests, rate limit=20/min: "
                  f"{ok_count} succeeded, {limited_count} got 429")
            assert ok_count == 20, f"Expected exactly 20 to succeed (the limit), got {ok_count}"
            assert ok_count + limited_count == N, "Some requests neither succeeded nor got a clean 429 — something broke"
            print("PASS: rate limit holds exactly at 20 under real concurrent HTTP load — no requests silently dropped or errored")


asyncio.run(main())
print("\nALL LOAD TEST CHECKS PASSED")
