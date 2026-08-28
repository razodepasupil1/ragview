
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
