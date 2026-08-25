import json

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse

from app.models.schemas import ChatRequest, ChatResponse
from app.services.rag import DocumentNotFound, answer_question, stream_answer
from app.services.rate_limit import chat_rate_limit

router = APIRouter(prefix="/chat", tags=["chat"])


@router.post("", response_model=ChatResponse)
async def chat(request: ChatRequest, user_id: str = Depends(chat_rate_limit)) -> ChatResponse:
    try:
        result = await answer_question(request.document_id, request.question, owner_id=user_id)
    except DocumentNotFound:
        raise HTTPException(404, "Document not found")

    return ChatResponse(
        answer=result["answer"],
        cited_chunk_ids=result["cited_chunk_ids"],
        cited_pages=result["cited_pages"],
        provider=result["provider"],
        cached=result.get("cached", False),
    )


@router.post("/stream")
async def chat_stream(request: ChatRequest, user_id: str = Depends(chat_rate_limit)) -> StreamingResponse:
    """
    SSE. The ownership check inside stream_answer happens before any
    content streams, so an unauthorized request gets a clean {"type":
    "error"} event and nothing else — not a stream that starts and then
    cuts off, which would be a worse way to fail. Rate limiting happens
    even earlier, as a dependency, so an over-limit request never reaches
    this function body at all — it gets a 429 with Retry-After before any
    connection to the LLM is attempted.
    """

    async def event_stream():
        async for event in stream_answer(request.document_id, request.question, owner_id=user_id):
            yield f"data: {json.dumps(event)}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")
