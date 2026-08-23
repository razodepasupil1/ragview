from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routers import chat, documents, health
from app.services import vector_store

app = FastAPI(title="Study Assistant API")


@app.on_event("startup")
async def startup() -> None:
    try:
        vector_store.ensure_schema()
    except RuntimeError:
        # The app can still boot, but the first database-backed request will fail
        # with a clear message pointing operators to the migration script.
        pass


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(documents.router)
app.include_router(chat.router)
