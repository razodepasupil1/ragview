
import asyncio
import re

from langchain_text_splitters import RecursiveCharacterTextSplitter

from app.core.config import settings
from app.services import embeddings, llm_router, vector_store
from app.services.extraction import extract_pages


_splitter = RecursiveCharacterTextSplitter(
    chunk_size=settings.chunk_size_tokens * 4,
    chunk_overlap=settings.chunk_overlap_tokens * 4,
)


def chunk_document(pages: list[tuple[int, str]]) -> list[dict]:
    chunks = []
    for page_number, text in pages:
        for piece in _splitter.split_text(text):
            chunks.append({"content": piece, "page_number": page_number})
    return chunks


async def ingest_document(pdf_bytes: bytes, file_name: str) -> str:
    pages = extract_pages(pdf_bytes)
    raw_chunks = chunk_document(pages)
    print(f"Extracted {len(pages)} pages and {len(raw_chunks)} chunks from {file_name}")
    document_id = vector_store.insert_document(file_name, "pdf", page_count=len(pages))

    try:
        vectors = await asyncio.to_thread(
            embeddings.embed_texts, [c["content"] for c in raw_chunks]
        )
        for chunk, vector in zip(raw_chunks, vectors):
            chunk["embedding"] = vector

        vector_store.insert_chunks(document_id, raw_chunks)
        vector_store.set_document_status(document_id, "ready")
    except Exception:
        vector_store.set_document_status(document_id, "failed")
        raise

    return document_id


def _build_prompt(question: str, chunks: list[dict]) -> list[dict]:
    context = "\n\n".join(
        f"[{i+1}] (page {c['page_number']}) {c['content']}" for i, c in enumerate(chunks)
    )
    system = (
        "Answer the question using ONLY the numbered excerpts below. "
        "If the excerpts don't contain the answer, say so plainly instead of guessing. "
        "End your reply on its own line formatted exactly as: SOURCES: 1,3 "
        "(the excerpt numbers you actually used — omit the line if you used none)."
    )
    return [
        {"role": "system", "content": f"{system}\n\nExcerpts:\n{context}"},
        {"role": "user", "content": question},
    ]


def _parse_sources(text: str, chunks: list[dict]) -> tuple[str, list[str]]:
    match = re.search(r"SOURCES:\s*([\d,\s]+)\s*$", text.strip())
    if not match:
        return text.strip(), []

    answer = text[: match.start()].strip()
    indices = [int(n) - 1 for n in re.findall(r"\d+", match.group(1))]
    cited_ids = [chunks[i]["id"] for i in indices if 0 <= i < len(chunks)]
    return answer, cited_ids


async def answer_question(document_id: str, question: str) -> dict:
    query_embedding = await asyncio.to_thread(embeddings.embed_query, question)
    chunks = vector_store.similarity_search(query_embedding, document_id, settings.retrieval_top_k)

    if not chunks:
        return {"answer": "No content found for this document yet.", "cited_chunk_ids": [], "provider": "n/a"}

    messages = _build_prompt(question, chunks)
    result = await llm_router.chat_completion(messages)
    answer, cited_ids = _parse_sources(result["content"], chunks)

    return {"answer": answer, "cited_chunk_ids": cited_ids, "provider": result["provider"]}
