-- Run once in Supabase's SQL Editor (Database -> SQL Editor -> New query).
-- Enabling the extension via the dashboard toggle (Database -> Extensions)
-- also works instead of the line below; either is fine.

create extension if not exists vector;

create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  file_name text not null,
  format text not null,
  status text not null default 'processing',
  page_count int,
  created_at timestamptz not null default now()
);

create table if not exists chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents(id) on delete cascade,
  content text not null,
  page_number int,
  -- 384 = BAAI/bge-small-en-v1.5's output dimension (fastembed's default).
  -- Change this if app/services/embeddings.py switches models.
  embedding vector(384),
  created_at timestamptz not null default now()
);

create index if not exists chunks_document_id_idx on chunks (document_id);

-- No ivfflat/hnsw index on `embedding` yet. Those speed up similarity
-- search by trading a small amount of accuracy, and they only pay off
-- once a table has real volume (thousands of rows) — for one document's
-- worth of chunks, an exact sequential scan is both simpler and just as
-- fast. Revisit alongside Sprint 6's load testing, not before.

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

-- Row-level security is deliberately not enabled here — there's no auth
-- yet (Sprint 4), so a policy would either block every request or be a
-- no-op. Enabling it now would be for-show, not real. Turn it on in
-- Sprint 4 alongside the owner_id column and real user sessions.
