import json

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse

from app.core.auth import get_current_user_id
from app.models.schemas import ChatRequest, ChatResponse
from app.services.conversation_store import append_messages, get_history
from app.services.rag import DocumentNotFound, answer_question, stream_answer
from app.services.rate_limit import chat_rate_limit

router = APIRouter(prefix="/chat", tags=["chat"])


@router.post("", response_model=ChatResponse)
async def chat(request: ChatRequest, user_id: str = Depends(chat_rate_limit)) -> ChatResponse:
    try:
        history = get_history(request.document_id, user_id)
        result = await answer_question(
            request.document_id,
            request.question,
            owner_id=user_id,
            history=history,
        )
    except DocumentNotFound:
        raise HTTPException(404, "Document not found")

    append_messages(
        request.document_id,
        user_id,
        [
            {"role": "user", "content": request.question},
            {"role": "assistant", "content": result["answer"]},
        ],
    )

    return ChatResponse(
        answer=result["answer"],
        cited_chunk_ids=result["cited_chunk_ids"],
        cited_pages=result["cited_pages"],
        provider=result["provider"],
        cached=result.get("cached", False),
    )


@router.post("/stream")
async def chat_stream(request: ChatRequest, user_id: str = Depends(chat_rate_limit)) -> StreamingResponse:
    history = get_history(request.document_id, user_id)

    async def event_stream():
        answer_parts = []
        async for event in stream_answer(
            request.document_id,
            request.question,
            owner_id=user_id,
            history=history,
        ):
            if event["type"] == "content":
                answer_parts.append(event["delta"])
            elif event["type"] == "done":
                append_messages(
                    request.document_id,
                    user_id,
                    [
                        {"role": "user", "content": request.question},
                        {"role": "assistant", "content": "".join(answer_parts)},
                    ],
                )
            yield f"data: {json.dumps(event)}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


@router.get("/history/{document_id}")
async def chat_history(document_id: str, user_id: str = Depends(get_current_user_id)) -> list[dict]:
    return get_history(document_id, user_id)
