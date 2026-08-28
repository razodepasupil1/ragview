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

create table if not exists chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents (id) on delete cascade,
  content text not null,
  page_number int,
  embedding vector(384),
  created_at timestamptz not null default now()
);

create index if not exists chunks_document_id_idx on chunks (document_id);
create index if not exists documents_owner_id_idx on documents (owner_id);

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

create table if not exists flashcards (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  front text not null,
  back text not null,
  source_page int,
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
