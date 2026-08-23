from app.services.vector_store import similarity_search
from fastapi import APIRouter, HTTPException
import asyncio


from app.models.schemas import ChatRequest, ChatResponse
from app.services.llm_router import AllProvidersExhausted
from app.services.rag import answer_question
from app.services import embeddings


router = APIRouter(prefix="/chat", tags=["chat"])


@router.post("", response_model=ChatResponse)
async def chat(request: ChatRequest) -> ChatResponse:
    try:
        #result = await answer_question(request.document_id, request.question)
        query_embedding = await asyncio.to_thread(embeddings.embed_query, request.question)
        result = similarity_search(
            query_embedding=query_embedding,
            document_id=request.document_id,
            top_k=5,
        )
        print("========== RETRIEVAL DEBUG ==========")
        print("Document ID:", request.document_id)
        print("Query:", request.question)
        print("Number of results:", len(result))

        for i, chunk in enumerate(result):
            print(f"\n--- RESULT {i + 1} ---")
            print("ID:", chunk["id"])
            print("Page:", chunk["page_number"])
            print("Similarity:", chunk["similarity"])
            print("Content:", chunk["content"][:1000])

        print("======================================")

    except AllProvidersExhausted as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    return ChatResponse(
        answer=result["answer"],
        cited_chunk_ids=result["cited_chunk_ids"],
        provider=result["provider"],
    )   
