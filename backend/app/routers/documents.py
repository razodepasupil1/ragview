from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, UploadFile
from pydantic import BaseModel

from app.core.auth import get_current_user_id
from app.core.config import settings
from app.services.job_queue import dispatch_ingestion
from app.services.rag import create_document_record
from app.services.rate_limit import upload_rate_limit
from app.services.vector_store import delete_document, get_document, list_documents

router = APIRouter(prefix="/documents", tags=["documents"])

_SUPPORTED_EXTENSIONS = {"pdf"}  # pptx/docx/txt/md join later


@router.get("")
async def get_documents(user_id: str = Depends(get_current_user_id)) -> list[dict]:
    return list_documents(user_id)


@router.get("/{document_id}")
async def get_document_by_id(document_id: str, user_id: str = Depends(get_current_user_id)) -> dict:
    doc = get_document(document_id, user_id)
    if not doc:
        raise HTTPException(404, "Document not found")
    return doc


@router.delete("/{document_id}")
async def delete_document_by_id(
    document_id: str, user_id: str = Depends(get_current_user_id)
) -> dict:
    if not delete_document(document_id, user_id):
        raise HTTPException(404, "Document not found")
    return {"deleted": True}


@router.post("")
async def upload_document(
    file: UploadFile, background_tasks: BackgroundTasks, user_id: str = Depends(upload_rate_limit)
) -> dict:
    extension = (file.filename or "").rsplit(".", 1)[-1].lower()
    if extension not in _SUPPORTED_EXTENSIONS:
        raise HTTPException(400, f"Unsupported format: .{extension} (PDF only until it's widened)")

    contents = await file.read()
    max_bytes = settings.max_upload_size_mb * 1024 * 1024
    if len(contents) > max_bytes:
        raise HTTPException(400, f"File exceeds the {settings.max_upload_size_mb}MB limit")

    document_id = create_document_record(file.filename or "untitled.pdf", owner_id=user_id)
    await dispatch_ingestion(background_tasks, document_id, contents)

    return {"document_id": document_id, "status": "processing"}


class _ProcessPayload(BaseModel):
    pdf_base64: str


@router.post("/{document_id}/process")
async def process_document_webhook(document_id: str, payload: _ProcessPayload, authorization: str | None = Header(default=None)):
    """
    UNVERIFIED, part of the QStash path flagged in job_queue.py. Checks a
    plain shared-secret bearer token, not QStash's real signed-JWT
    verification scheme (Upstash-Signature) — implementing that correctly
    without a real QStash account to test against would be guessing at a
    security boundary, which is exactly the category of mistake this
    codebase has otherwise tried hard to avoid. Upgrade this before
    relying on it: https://upstash.com/docs/qstash/features/security
    """
    if not settings.qstash_token or authorization != f"Bearer {settings.qstash_token}":
        raise HTTPException(401, "Invalid or missing webhook credentials")

    import base64
    from app.services.rag import process_document

    await process_document(document_id, base64.b64decode(payload.pdf_base64))
    return {"status": "processed"}
