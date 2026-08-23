from fastapi import APIRouter, HTTPException, UploadFile

from app.core.config import settings
from app.services.extraction import ExtractionError
from app.services.rag import ingest_document

router = APIRouter(prefix="/documents", tags=["documents"])

_SUPPORTED_EXTENSIONS = {"pdf"}  # pptx/docx/txt/md join in Sprint 3


@router.post("")
async def upload_document(file: UploadFile) -> dict:
    extension = (file.filename or "").rsplit(".", 1)[-1].lower()
    if extension not in _SUPPORTED_EXTENSIONS:
        raise HTTPException(400, f"Unsupported format: .{extension} (PDF only until Sprint 3)")

    contents = await file.read()
    max_bytes = settings.max_upload_size_mb * 1024 * 1024
    if len(contents) > max_bytes:
        raise HTTPException(400, f"File exceeds the {settings.max_upload_size_mb}MB limit")

    try:
        document_id = await ingest_document(contents, file.filename or "untitled.pdf")
    except ExtractionError as exc:
        raise HTTPException(422, str(exc)) from exc

    return {"document_id": document_id, "status": "ready"}
