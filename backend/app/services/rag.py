
import asyncio
import re
from collections import Counter

from langchain_text_splitters import RecursiveCharacterTextSplitter

from app.core.config import settings
from app.services import cache, embeddings, llm_router, vector_store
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


class DocumentNotFound(Exception):
    pass


def create_document_record(file_name: str, owner_id: str) -> str:
    return vector_store.insert_document(file_name, "pdf", page_count=None, owner_id=owner_id)


async def process_document(document_id: str, pdf_bytes: bytes) -> None:
    try:
        pages = extract_pages(pdf_bytes)
        vector_store.set_document_page_count(document_id, len(pages))

        raw_chunks = chunk_document(pages)
        vectors = await asyncio.to_thread(embeddings.embed_texts, [c["content"] for c in raw_chunks])
        for chunk, vector in zip(raw_chunks, vectors):
            chunk["embedding"] = vector

        vector_store.insert_chunks(document_id, raw_chunks)
        vector_store.set_document_status(document_id, "ready")
    except Exception:
        vector_store.set_document_status(document_id, "failed")
        raise


async def ingest_document(pdf_bytes: bytes, file_name: str, owner_id: str) -> str:
    document_id = create_document_record(file_name, owner_id)
    await process_document(document_id, pdf_bytes)
    return document_id


def _build_prompt(question: str, chunks: list[dict], history: list[dict] | None = None) -> list[dict]:
    context = "\n\n".join(
        f"[{i+1}] (page {c['page_number']}) {c['content']}" for i, c in enumerate(chunks)
    )
    system = (
        "Answer the question using ONLY the numbered excerpts below. "
        "If the excerpts don't contain the answer, say so plainly instead of guessing. "
        "Format the answer in clean Markdown: use short headings when useful, "
        "separate paragraphs with blank lines, use bullets or numbered lists for multiple items, "
        "and use fenced code blocks when code is requested. "
        "Do not use Markdown tables unless a table is the clearest format. "
        "End your reply on its own line formatted exactly as: SOURCES: 1,3 "
        "(the excerpt numbers you actually used — omit the line if you used none)."
    )
    messages = [{"role": "system", "content": f"{system}\n\nExcerpts:\n{context}"}]
    messages.extend(history or [])
    messages.append({"role": "user", "content": question})
    return messages


def _parse_sources(text: str, chunks: list[dict]) -> tuple[str, list[str], dict[int, int]]:
    match = re.search(r"SOURCES:\s*([\d,\s]+)\s*$", text.strip())
    answer = text[: match.start()].strip() if match else text.strip()
    source_numbers = [
        int(n) for n in re.findall(r"【(\d+)(?:†L\d+(?:-L\d+)?)?】", answer)
    ]
    if match:
        source_numbers.extend(int(n) for n in re.findall(r"\d+", match.group(1)))

    cited_ids = []
    source_pages = {}
    for source_number in source_numbers:
        index = source_number - 1
        if 0 <= index < len(chunks):
            chunk = chunks[index]
            cited_ids.append(chunk["id"])
            source_pages[source_number] = chunk["page_number"]
    return answer, list(dict.fromkeys(cited_ids)), source_pages


_STOP_WORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "how",
    "in", "is", "it", "of", "on", "or", "that", "the", "this", "to", "was",
    "what", "when", "where", "which", "who", "why", "with",
}


def _terms(text: str) -> list[str]:
    return [
        word
        for word in re.findall(r"[a-z0-9]+", text.lower())
        if word not in _STOP_WORDS and len(word) > 1
    ]


def _rerank_chunks(question: str, chunks: list[dict], limit: int) -> list[dict]:
    """Combine vector rank with lexical coverage, so exact terms and concepts both count."""
    if len(chunks) <= limit:
        return chunks

    query_terms = set(_terms(question))
    scored: list[tuple[float, int, dict]] = []
    for vector_rank, chunk in enumerate(chunks):
        chunk_terms = Counter(_terms(chunk["content"]))
        overlap = sum(
            min(count, chunk_terms.get(term, 0))
            for term, count in Counter(query_terms).items()
        )
        coverage = overlap / max(len(query_terms), 1)
        vector_score = 1 / (60 + vector_rank)
        lexical_score = coverage
        # Reciprocal-rank style vector score plus lexical coverage.
        score = (0.72 * vector_score) + (0.28 * lexical_score)
        scored.append((score, vector_rank, chunk))

    scored.sort(key=lambda item: (-item[0], item[1]))
    return [chunk for _, _, chunk in scored[:limit]]


async def answer_question(
    document_id: str,
    question: str,
    owner_id: str,
    history: list[dict] | None = None,
) -> dict:
    if vector_store.get_document(document_id, owner_id) is None:
        raise DocumentNotFound()

    if not history:
        cached = await cache.get_cached_answer(document_id, question)
        if cached is not None:
            return {**cached, "cached": True}

    query_embedding = await asyncio.to_thread(embeddings.embed_query, question)
    candidates = vector_store.similarity_search(
        query_embedding,
        document_id,
        max(settings.retrieval_top_k * 4, 20),
    )
    chunks = _rerank_chunks(question, candidates, settings.retrieval_top_k)

    if not chunks:
        return {"answer": "No content found for this document yet.", "cited_chunk_ids": [], "provider": "n/a"}

    messages = _build_prompt(question, chunks, history)
    result = await llm_router.chat_completion(messages)
    answer, cited_ids, source_pages = _parse_sources(result["content"], chunks)
    cited_pages = sorted({c["page_number"] for c in chunks if c["id"] in cited_ids})

    response = {
        "answer": answer,
        "cited_chunk_ids": cited_ids,
        "cited_pages": cited_pages,
        "cited_source_pages": source_pages,
        "provider": result["provider"],
    }
    await cache.set_cached_answer(document_id, question, response)
    return response



async def stream_answer(
    document_id: str,
    question: str,
    owner_id: str,
    history: list[dict] | None = None,
):
    if vector_store.get_document(document_id, owner_id) is None:
        yield {"type": "error", "message": "Document not found"}
        return

    if not history:
        cached = await cache.get_cached_answer(document_id, question)
        if cached is not None:
            yield {"type": "content", "delta": cached["answer"]}
            yield {
                "type": "done",
                "cited_chunk_ids": cached["cited_chunk_ids"],
                "cited_pages": cached["cited_pages"],
                "provider": cached["provider"],
                "cached": True,
                "cited_source_pages": cached.get("cited_source_pages", {}),
            }
            return

    query_embedding = await asyncio.to_thread(embeddings.embed_query, question)
    candidates = vector_store.similarity_search(
        query_embedding,
        document_id,
        max(settings.retrieval_top_k * 4, 20),
    )
    chunks = _rerank_chunks(question, candidates, settings.retrieval_top_k)

    if not chunks:
        yield {"type": "content", "delta": "No content found for this document yet."}
        yield {
            "type": "done",
            "cited_chunk_ids": [],
            "cited_pages": [],
            "cited_source_pages": {},
            "provider": "n/a",
        }
        return

    messages = _build_prompt(question, chunks, history)

    full_text = ""
    result_meta: dict = {}

    try:
        async for delta in llm_router.stream_chat_completion(messages, result_meta=result_meta):
            full_text += delta
    except llm_router.AllProvidersExhausted as exc:
        yield {"type": "error", "message": str(exc)}
        return

    answer, cited_ids, source_pages = _parse_sources(full_text, chunks)
    for start in range(0, len(answer), 24):
        yield {"type": "content", "delta": answer[start:start + 24]}

    cited_pages = sorted({c["page_number"] for c in chunks if c["id"] in cited_ids})

    await cache.set_cached_answer(document_id, question, {
        "answer": answer,
        "cited_chunk_ids": cited_ids,
        "cited_pages": cited_pages,
        "cited_source_pages": source_pages,
        "provider": result_meta.get("provider", "unknown"),
    })

    yield {
        "type": "done",
        "cited_chunk_ids": cited_ids,
        "cited_pages": cited_pages,
        "cited_source_pages": source_pages,
        "provider": result_meta.get("provider", "unknown"),
    }
