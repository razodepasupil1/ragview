"""Mirrors frontend/src/types/document.ts."""

from datetime import datetime
from enum import Enum

from pydantic import BaseModel, Field


class DocumentStatus(str, Enum):
    UPLOADING = "uploading"
    PROCESSING = "processing"
    READY = "ready"
    FAILED = "failed"


class SupportedFormat(str, Enum):
    PDF = "pdf"
    PPTX = "pptx"
    DOCX = "docx"
    TXT = "txt"
    MD = "md"


class StudyDocument(BaseModel):
    id: str
    owner_id: str
    file_name: str
    format: SupportedFormat
    status: DocumentStatus
    page_count: int | None = None
    created_at: datetime


class DocumentChunk(BaseModel):
    id: str
    document_id: str
    content: str
    page_number: int | None = None
    embedding: list[float] | None = None


class ChatRequest(BaseModel):
    document_id: str
    question: str = Field(min_length=1, max_length=2000)


class ChatResponse(BaseModel):
    answer: str
    cited_chunk_ids: list[str]
    cited_pages: list[int]
    provider: str
    cached: bool = False
