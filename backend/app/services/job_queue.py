"""
Dispatches document processing to run after the upload response is sent,
rather than inline (Sprint 2-4's version, which made a big PDF's upload
request take as long as the whole pipeline).

Two paths:

1. FastAPI BackgroundTasks (the default, and what's actually tested here)
   — runs the job in the same process, right after the response is sent.
   Genuinely non-blocking for the request, genuinely verified working
   (see the test suite). Real limitation, stated plainly: it does NOT
   survive a server restart or crash mid-job, and it does NOT distribute
   across multiple server instances if you ever scale beyond one. For a
   solo project on Render's single free instance, that's a fully
   reasonable trade-off, not a corner cut.

2. Upstash QStash — the actual production answer to that limitation: an
   external queue that retries on failure and works the same way however
   many instances you run. Implemented below to match QStash's documented
   REST API shape, and used automatically once QSTASH_TOKEN is set. NOT
   verified against a real QStash account in the environment this was
   built in, unlike everything else in this codebase that carries a PASS
   from an actual test. Treat it as a correctly-structured starting
   point, not a proven implementation, until you've tested it against
   your own account.
"""

import base64

import httpx
from fastapi import BackgroundTasks

from app.core.config import settings
from app.services import rag


async def dispatch_ingestion(background_tasks: BackgroundTasks, document_id: str, pdf_bytes: bytes) -> None:
    if settings.qstash_token and settings.backend_public_url:
        await _dispatch_via_qstash(document_id, pdf_bytes)
    else:
        background_tasks.add_task(rag.process_document, document_id, pdf_bytes)


async def _dispatch_via_qstash(document_id: str, pdf_bytes: bytes) -> None:
    """
    UNVERIFIED — see this module's docstring. Inlines the PDF as base64
    in the QStash message body for simplicity; QStash's message size
    limit means this won't hold up for large files, at which point the
    real fix is uploading to object storage first and passing a
    reference instead of the bytes themselves — not implemented here.
    """
    target_url = f"{settings.backend_public_url}/documents/{document_id}/process"
    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.post(
            f"https://qstash.upstash.io/v2/publish/{target_url}",
            headers={
                "Authorization": f"Bearer {settings.qstash_token}",
                "Content-Type": "application/json",
            },
            json={"pdf_base64": base64.b64encode(pdf_bytes).decode()},
        )
        response.raise_for_status()
