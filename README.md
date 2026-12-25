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

## Stack boundaries

- PostgreSQL + pgvector stores documents, chunks, embeddings, flashcards, and accounts.
- Redis caches repeated answers.
- JWTs authenticate API requests; passwords are hashed with bcrypt.
- Groq chat completions use the OpenAI-compatible Python client.
- Local FastEmbed embeddings do not require an embedding API.
