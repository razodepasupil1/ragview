# Study Assistant — Sprint 6 complete

A RAG-powered study assistant: upload your own lecture notes or slides,
chat with them, every answer cited to the source page. Project 1 of a
three-project AI engineering plan for the school year.

## What's real vs. stubbed

| Piece | Status |
|---|---|
| RAG pipeline, streaming chat, multi-document, auth, caching, async upload | Working — Sprints 2-5 |
| **Per-user rate limiting on chat and upload** | **Working — Sprint 6** |
| **Real concurrent load test, run and passing** | **Working — Sprint 6** |
| RAGAS evaluation | Not started — Sprint 7 |
| PPTX/DOCX/TXT/MD support (PDF-only) | Still not started |

## Sprint 6: what actually happened

**Rate limiting** (`app/services/rate_limit.py`): per-user, Redis-backed
fixed-window counters on `/chat`, `/chat/stream`, and `/documents`
(upload). Deliberately not a sliding window or token bucket — a fixed
window can let a burst near a window boundary through at up to ~2x the
nominal limit, which is a real, known trade-off, not an oversight, and
doesn't matter for protecting a free-tier budget from casual abuse.

**Tested for the thing that actually matters**: not just "does the
counter work sequentially" but "does it hold under genuine concurrent
requests" — 50 truly simultaneous requests (via `asyncio.gather`)
against a limit of 10 let through *exactly* 10, proving Redis's `INCR`
atomicity holds under real race conditions. This is exactly the kind of
bug that passes every sequential test and then fails silently under
real traffic.

**Load testing** (`tests/load_test.py`): genuine concurrent HTTP-shaped
traffic against the real FastAPI app — real ASGI request/response
handling via `httpx`'s ASGI transport, not a plain function call. 200
concurrent `/health` requests, 0 errors. 40 concurrent `/chat` requests
against a 20/minute limit: exactly 20 succeeded, exactly 20 got a clean
429, none dropped or errored. Honest limitation, stated once clearly:
this sandbox has no real Supabase project, so a genuinely separate
`uvicorn` subprocess would 500 immediately on missing credentials
rather than test anything — this test hits the real app object directly
with the same downstream mocks used throughout the rest of the test
suite, which exercises the real auth/rate-limit/cache code but not real
network latency or a real second process under load.

**A real bug, found by taking the sprint plan's own warning
seriously** ("almost always the DB connection pool" breaks first
under load): `vector_store.get_client()` was calling
`create_client()` — building a brand new Supabase client and its
underlying HTTP connection pool — on *every single database call*,
instead of reusing one. Fixed to a cached singleton. Couldn't be proven
with a real load test against an actual Supabase project in this
sandbox, but the fix is correct regardless of what a load test would
have shown, and it's exactly the class of bug the sprint plan predicted.

## Setup

Same as Sprint 5, plus optionally:
```bash
pip install -r requirements-dev.txt   # locust, only needed for load testing
python3 tests/test_rate_limit.py      # needs local Redis running
python3 tests/load_test.py            # same
```

## Next: Sprint 7

RAGAS evaluation — a golden Q&A dataset and the four standard metrics
(faithfulness, answer relevancy, context precision, context recall).
Worth flagging now, not after building it: RAGAS's metrics are
LLM-as-judge — they need real model calls to produce real scores. This
sandbox can build and test the harness itself (a golden dataset, the
scoring pipeline, result formatting) but can't produce real numbers
without a real API key, the same limitation as everywhere else real
provider calls were needed.
