# RagView

A local document study application built with Next.js, FastAPI, PostgreSQL/pgvector,
Redis, JWT authentication, and Groq (through the OpenAI-compatible client).

## Local services

Install and start the Homebrew services:

```bash
./scripts/setup-local.sh
```

Create backend and frontend environment files:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.local.example frontend/.env.local
```

Put a Groq API key in `backend/.env`, then create Python and Node environments:

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cd ../frontend
pnpm install
```

## Run

In two terminals:

```bash
cd backend
.venv/bin/python -m uvicorn app.main:app --reload --port 8000
```

```bash
cd frontend
pnpm dev
```

Open http://localhost:3000. The API is available at http://127.0.0.1:8000.

The default database URL is `postgresql://localhost/ragview`. Update `DATABASE_URL`
in `backend/.env` if your local PostgreSQL user or database configuration differs.
Use a long random value for `JWT_SECRET`.

If your local database already has the original one-conversation-per-document
schema, apply the conversation migration once:

```bash
psql -d ragview -f backend/migrations/001_multiple_conversations.sql
```

## Stack boundaries

- PostgreSQL + pgvector stores documents, chunks, embeddings, flashcards, and accounts.
- Redis caches repeated answers.
- JWTs authenticate API requests; passwords are hashed with bcrypt.
- Groq chat completions use the OpenAI-compatible Python client.
- Local FastEmbed embeddings do not require an embedding API.

## Free publishing stack

The recommended free-tier production stack is:

- **Frontend:** Vercel free tier — Next.js hosting with automatic HTTPS.
- **API:** Render free web service — FastAPI Docker deployment (the service sleeps after inactivity).
- **Vector storage:** Supabase free Postgres — enable the `vector` extension and use the Supabase pooler connection string as `DATABASE_URL`. Supabase pgvector stores documents, chunks, embeddings, accounts, and flashcards.
- **Redis:** Upstash free Redis — use its TLS Redis URL as `REDIS_URL`. Redis is optional; the app continues without it, but repeated answers are not cached.
- **LLM:** Groq free tier — set `GROQ_API_KEY`.

For a publishable deployment:

1. Create a Supabase project, enable the `vector` extension, and run the SQL migrations in `backend/supabase/`.
2. Create an Upstash Redis database and copy its TLS URL.
3. Deploy `backend/` to Render with `render.yaml`. Set `DATABASE_URL`, `REDIS_URL`, `GROQ_API_KEY`, `CORS_ORIGINS` (your Vercel URL), `BACKEND_PUBLIC_URL`, and `QSTASH_TOKEN` if using background processing.
4. Deploy `frontend/` to Vercel. Set `NEXT_PUBLIC_BACKEND_URL` to the Render API URL at build time.
5. Add the Vercel URL to `CORS_ORIGINS` as a JSON array, for example `["https://ragview.vercel.app"]`.

The free tiers are suitable for demos and personal use. Supabase/Upstash quotas, Render cold starts, and provider usage limits apply.
