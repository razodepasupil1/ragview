# Study Assistant — Sprint 1 scaffold

A RAG-powered study assistant: upload your own lecture notes or slides,
chat with them, generate quizzes and flashcards, every answer cited to
the source page. This is Project 1 of a three-project AI engineering
plan for the school year — see "what's real vs. stubbed" below for
exactly where Sprint 1 ends and Sprint 2 begins.

## Structure

```
study-assistant/
├── frontend/   Next.js 16 + TypeScript + Tailwind (App Router)
└── backend/    FastAPI (Python) — the AI service
```

Two services, not one, on purpose: the Next.js app is your web shell
(you already know this stack cold), FastAPI is where the RAG/LLM logic
actually lives. That's the same polyglot split a lot of real AI
products use, not just an excuse to learn Python.

See `docs/folder-structure.md` for what every folder inside each
service is for.

## What's real vs. stubbed

| Piece | Status |
|---|---|
| Next.js app, routing, build pipeline | Working — `pnpm build` passes clean |
| File upload UI + validation (format, size) | Working |
| FastAPI server, CORS, health check | Working |
| Multi-provider LLM fallback (Gemini → Groq → Cerebras) | Working — real logic, tested |
| Document text extraction (PDF/PPTX/DOCX) | Stub — Sprint 2 |
| Chunking, embedding, pgvector storage | Stub — Sprint 2 |
| Retrieval + answer generation | Stub — Sprint 2 |
| Auth, multi-tenancy | Not started — Sprint 4 |
| Caching, background jobs, quizzes/flashcards | Not started — Sprint 4-5 |

No `.drawio` diagrams, DFDs, or a full test suite yet, deliberately —
those are accurate once there's a real schema and a real request flow
to document (end of Sprint 2), not before. The one exception is the
architecture diagram from the original planning conversation, which
already describes this system's shape correctly: client → rate-limited
API → cache → vector DB + LLM.

## Setup

### 1. Free-tier accounts you'll need

- **[Supabase](https://supabase.com)** — free project, then enable the
  `vector` extension under Database → Extensions
- **[Upstash](https://upstash.com)** — free Redis + QStash (needed from
  Sprint 5 on, not yet)
- **LLM keys** — get at least one, ideally all three for real fallback
  coverage:
  - [Google AI Studio](https://aistudio.google.com) → Gemini API key
  - [Groq Console](https://console.groq.com) → API key
  - [Cerebras Cloud](https://cloud.cerebras.ai) → API key

### 2. Backend

```bash
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # fill in at least one LLM key
uvicorn app.main:app --reload
```

Runs at `http://localhost:8000` — check `http://localhost:8000/health`.

### 3. Frontend

```bash
cd frontend
pnpm install
cp .env.local.example .env.local   # Supabase URL/anon key, once you have a project
pnpm dev
```

Runs at `http://localhost:3000`.

## Where this leaves you

This is "Sprint 1 done" from the build plan: both services run, are
deploy-ready (Vercel + Render), upload validates real files against
real constraints, and the LLM fallback works end to end against real
provider APIs — try it by calling `chat_completion()` with a real key
in `.env`.

Sprint 2 is chunking → embedding → retrieval → generation, in
`backend/app/services/rag.py`. It's left as `NotImplementedError`
rather than scaffolded, on purpose — that's the part worth
understanding by building it yourself, not receiving finished.

Before writing it, you should be able to explain (see Sprint 1, week
1 of the build plan): why chunk size/overlap changes retrieval
quality, and why cosine similarity works as a relevance proxy for
embeddings. If you can't yet, hand-roll one retrieval in a notebook
first — twenty minutes there is what makes everything in `rag.py`
click instead of feeling like copied code.
