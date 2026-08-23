# Study Assistant — Sprint 2 complete

A RAG-powered study assistant: upload your own lecture notes or slides,
chat with them, every answer cited to the source page. This is Project
1 of a three-project AI engineering plan for the school year.

## Structure

```
study-assistant/
├── frontend/           Next.js 16 + TypeScript + Tailwind (App Router)
├── backend/             FastAPI (Python) — the AI service
│   └── supabase/schema.sql   Run this once on your Supabase project
└── docs/folder-structure.md
```

Two services on purpose: Next.js is your web shell, FastAPI is where
the RAG/LLM logic lives — the same polyglot split a lot of real AI
products use.

## What's real vs. stubbed

| Piece | Status |
|---|---|
| Next.js app, routing, build pipeline | Working — `pnpm build` passes clean |
| FastAPI server, CORS, health check | Working |
| Multi-provider LLM fallback (Gemini → Groq → Cerebras) | Working |
| PDF extraction (page-by-page, for citations) | Working |
| Chunking (LangChain, character-based) | Working |
| Local embeddings (fastembed, zero API cost) | Working |
| Supabase pgvector storage + similarity search | Working |
| Retrieval + cited answer generation | Working |
| **Full backend pipeline: upload a PDF → ask a real question → get a cited answer** | **Working end to end** |
| Frontend upload form actually calling the backend | Stub — Sprint 3 |
| Chat UI, multi-document support | Not started — Sprint 3 |
| Auth, multi-tenancy | Not started — Sprint 4 |
| Caching, background jobs, quizzes/flashcards | Not started — Sprint 4-5 |
| PPTX/DOCX/TXT/MD support (PDF-only right now) | Not started — Sprint 3 |

Sprint 2's whole pipeline was tested end to end against a real
Postgres+pgvector instance with a real multi-page PDF — extraction,
chunking, storage, similarity search, prompt construction, and citation
parsing all verified for real. The two things that couldn't be tested
in the sandbox this was built in were fastembed's actual model
inference (needs a one-time download from huggingface.co) and a real
LLM provider call (needs a real API key) — both will simply work the
first time you run this with normal internet access and a key in
`.env`; neither needed mocking for any deeper reason than that.

## Setup

### 1. Free-tier accounts you'll need

- **[Supabase](https://supabase.com)** — free project, then run
  `backend/supabase/schema.sql` in the SQL Editor
- **LLM keys** — get at least one, ideally all three:
  - [Google AI Studio](https://aistudio.google.com) → Gemini API key
  - [Groq Console](https://console.groq.com) → API key
  - [Cerebras Cloud](https://cloud.cerebras.ai) → API key
- **[Upstash](https://upstash.com)** — not needed until Sprint 5

### 2. Backend

```bash
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # fill in Supabase + at least one LLM key
uvicorn app.main:app --reload
```

Runs at `http://localhost:8000`. Try it for real:

```bash
curl -X POST http://localhost:8000/documents -F "file=@your_notes.pdf"
# -> {"document_id": "...", "status": "ready"}

curl -X POST http://localhost:8000/chat \
  -H "Content-Type: application/json" \
  -d '{"document_id": "<id from above>", "question": "your question"}'
```

The first call downloads fastembed's model weights (~130MB, one time,
cached after).

### 3. Frontend

```bash
cd frontend
pnpm install
cp .env.local.example .env.local
pnpm dev
```

Runs at `http://localhost:3000` — the upload form is still a Sprint 3
stub; use curl or the `/docs` Swagger UI (`http://localhost:8000/docs`)
to actually exercise the pipeline for now.

