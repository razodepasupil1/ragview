from fastapi import APIRouter, HTTPException, UploadFile

from app.core.config import settings
from app.models.schemas import SupportedFormat

router = APIRouter(prefix="/documents", tags=["documents"])

_EXTENSION_TO_FORMAT = {
    "pdf": SupportedFormat.PDF,
    "pptx": SupportedFormat.PPTX,
    "docx": SupportedFormat.DOCX,
    "txt": SupportedFormat.TXT,
    "md": SupportedFormat.MD,
}


@router.post("")
async def upload_document(file: UploadFile) -> dict:
    extension = (file.filename or "").rsplit(".", 1)[-1].lower()
    if extension not in _EXTENSION_TO_FORMAT:
        raise HTTPException(400, f"Unsupported format: .{extension}")

    contents = await file.read()
    max_bytes = settings.max_upload_size_mb * 1024 * 1024
    if len(contents) > max_bytes:
        raise HTTPException(400, f"File exceeds the {settings.max_upload_size_mb}MB limit")

    # TODO (Sprint 2):
    #   1. Extract text (PyMuPDF for PDF, python-pptx, python-docx, or read
    #      directly for txt/md).
    #   2. Insert a row into Supabase `documents` (status="processing").
    #   3. Push chunking+embedding onto an Upstash QStash job — don't do it
    #      inline, or a big PDF blocks this request for a long time.
    raise HTTPException(501, "Upload validated, but the extraction pipeline is Sprint 2's build.")
