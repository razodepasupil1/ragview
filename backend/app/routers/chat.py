from fastapi import APIRouter, HTTPException

from app.models.schemas import ChatRequest, ChatResponse

router = APIRouter(prefix="/chat", tags=["chat"])


@router.post("", response_model=ChatResponse)
async def chat(request: ChatRequest) -> ChatResponse:
    # TODO (Sprint 2), once app/services/rag.py is implemented:
    #   chunks = await rag.retrieve(request.question, request.document_id)
    #   messages = rag.build_prompt(request.question, chunks)
    #   result = await llm_router.chat_completion(messages)
    #   return ChatResponse(
    #       answer=result["content"],
    #       cited_chunk_ids=[c.id for c in chunks],
    #       provider=result["provider"],
    #   )
    raise HTTPException(501, "Wire this up once app/services/rag.py is implemented (Sprint 2).")
