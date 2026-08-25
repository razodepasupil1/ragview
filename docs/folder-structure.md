# Folder structure

## frontend/src/

| Folder | Purpose |
|---|---|
| `app/` | Next.js App Router — pages, layouts, route handlers |
| `components/ui/` | Small, generic, reusable primitives (Button, Input) — no business logic |
| `components/forms/` | Form-specific components |
| `components/layouts/` | Page-level layout components (headers, shells) |
| `components/shared/` | Feature components tied to this product's domain but used in more than one place (e.g. `DocumentUpload`) |
| `features/` | Larger, self-contained feature modules as the app grows (e.g. a future `features/quiz/`) |
| `hooks/` | Reusable React hooks |
| `lib/` | Third-party client setup (Supabase, etc.) |
| `services/` | Frontend-side calls to the FastAPI backend |
| `repository/` | Data-access abstractions, for if/when direct Supabase queries need a layer over them |
| `actions/` | Next.js Server Actions |
| `types/` | Shared TypeScript types |
| `interfaces/` | Reserved for contracts distinct from data types, if the project grows enough to need the split |
| `constants/` | App-wide constants — no magic numbers scattered elsewhere |
| `utils/` | Pure utility functions |
| `proxy.ts` | Next.js 16's request-interception entry point (renamed from `middleware.ts` — the old name now warns as deprecated). Has to live at `src/` root, not in a folder. |

`features/`, `interfaces/`, `repository/`, and `hooks/` are still empty
— included because the original spec called for them and Sprint 3-4
will need them.

## backend/app/

| Folder | Purpose |
|---|---|
| `core/` | App-wide configuration (`config.py`, one `Settings` object instead of scattered `os.getenv()` calls) |
| `routers/` | FastAPI route handlers, one file per resource |
| `services/` | Business logic: `extraction.py` (PDF text), `embeddings.py` (local, via fastembed), `vector_store.py` (Supabase pgvector reads/writes), `rag.py` (chunking, prompt construction, citation parsing — the orchestration layer), `llm_router.py` (multi-provider fallback) |
| `models/` | Pydantic schemas, kept in sync by hand with `frontend/src/types/` |
| `supabase/` | `schema.sql` — run once on a real Supabase project (tables, the `vector` extension, and the `match_chunks` similarity-search function) |
