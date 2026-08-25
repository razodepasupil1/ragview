-- Run once in Supabase's SQL Editor. Safe to re-run: uses `if not exists`
-- and `create or replace` throughout, except the owner_id column add,
-- which is guarded separately below for existing Sprint 1-3 databases.

create extension if not exists vector;

create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  file_name text not null,
  format text not null,
  status text not null default 'processing',
  page_count int,
  created_at timestamptz not null default now()
);

-- If you're upgrading an existing Sprint 1-3 database instead of running
-- this fresh, owner_id can't be added `not null` while old rows exist
-- with no owner — either delete your test documents first, or run:
--   alter table documents add column owner_id uuid references auth.users(id);
--   -- backfill owner_id manually, then:
--   alter table documents alter column owner_id set not null;

create table if not exists chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents (id) on delete cascade,
  content text not null,
  page_number int,
  -- 384 = BAAI/bge-small-en-v1.5's output dimension (fastembed's default).
  embedding vector(384),
  created_at timestamptz not null default now()
);

create index if not exists chunks_document_id_idx on chunks (document_id);
create index if not exists documents_owner_id_idx on documents (owner_id);

-- No ivfflat/hnsw vector index yet — still not worth it below real data
-- volume. Revisit alongside Sprint 6's load testing.

create or replace function match_chunks (
  query_embedding vector(384),
  match_document_id uuid,
  match_count int default 5
)
returns table (
  id uuid,
  content text,
  page_number int,
  similarity float
)
-- security invoker (the default for a plain `language sql` function, but
-- named explicitly here): runs as whoever calls it, not as the function's
-- owner, so RLS applies to a caller using their own JWT. Doesn't change
-- anything about how *this backend* uses it today (see the note below),
-- but matters if a future direct-from-browser Supabase call ever needs it.
security invoker
language sql stable
as $$
  select
    chunks.id,
    chunks.content,
    chunks.page_number,
    1 - (chunks.embedding <=> query_embedding) as similarity
  from chunks
  where chunks.document_id = match_document_id
  order by chunks.embedding <=> query_embedding
  limit match_count;
$$;

-- ============================================================
-- Row-Level Security — read this before assuming it protects you
-- ============================================================
--
-- These policies are real and correct, but they only matter for queries
-- that go through Supabase's PostgREST layer using a user's own JWT
-- (anon key + Authorization: Bearer <user token>). This backend's
-- vector_store.py uses the SERVICE ROLE key for every query, and the
-- service role bypasses RLS entirely, by design, on every table.
--
-- That means the RLS policies below are NOT what's currently stopping
-- one user from seeing another user's documents. What actually enforces
-- that, right now, is app/routers/documents.py and chat.py explicitly
-- filtering every query by the caller's verified owner_id in Python —
-- see app/core/auth.py and the owner_id parameters threaded through
-- vector_store.py.
--
-- These policies still belong here, for two real reasons: (1) they're
-- the correct database-level design regardless of what today's backend
-- happens to do, and (2) they're what actually protects you the moment
-- anything — a future feature, a different service, a bug that
-- accidentally exposes the anon key path — queries this database
-- without going through this specific backend's Python filtering.
-- Defense in depth means the second layer still holds if the first one
-- has a bug in it; it doesn't mean either layer alone is optional.

alter table documents enable row level security;
alter table chunks enable row level security;

create policy "Users can view their own documents"
  on documents for select
  using (auth.uid() = owner_id);

create policy "Users can insert their own documents"
  on documents for insert
  with check (auth.uid() = owner_id);

create policy "Users can update their own documents"
  on documents for update
  using (auth.uid() = owner_id);

create policy "Users can delete their own documents"
  on documents for delete
  using (auth.uid() = owner_id);

create policy "Users can view chunks of their own documents"
  on chunks for select
  using (
    exists (
      select 1 from documents
      where documents.id = chunks.document_id
      and documents.owner_id = auth.uid()
    )
  );

-- No insert/update/delete policy on chunks for regular users — only this
-- backend writes chunks (via service role, at ingest time), and it
-- should stay that way; a user directly inserting fabricated "chunks"
-- for their own document would poison their own RAG answers, which is
-- low-stakes, but there's no reason to allow it either.

create table if not exists flashcards (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  front text not null,
  back text not null,
  source_page int,
  -- SM-2 spaced-repetition state — see app/services/quiz.py's sm2_update.
  ease_factor float not null default 2.5,
  interval_days int not null default 0,
  repetitions int not null default 0,
  next_review_date date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists flashcards_owner_due_idx on flashcards (owner_id, next_review_date);

alter table flashcards enable row level security;

create policy "Users manage their own flashcards"
  on flashcards for all
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);
