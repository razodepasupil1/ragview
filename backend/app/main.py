from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routers import chat, documents, health

app = FastAPI(title="Study Assistant API")

# Sprint 1: wide open for local dev. Tighten to your actual Vercel domain
# before this is public — CORS is not a security boundary on its own,
# but there's no reason to leave it wildcarded once you have a real URL.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(documents.router)
app.include_router(chat.router)
