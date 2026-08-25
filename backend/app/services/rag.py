"""
Sprint 2's actual build. The fundamentals check from Sprint 1, week 1
should make every choice here legible rather than magic:
  - chunk_document splits on paragraph/sentence boundaries where
    possible (LangChain's RecursiveCharacterTextSplitter), sized in
    characters (~4 chars/token as a rule of thumb) rather than exact
    token counts — see the splitter setup below for why.
  - retrieve embeds the question and asks Postgres for the closest
    chunks by cosine distance (app/services/vector_store.py).
  - Citations are handled as small reference numbers ([1], [2]...) in
    the prompt rather than asking the model to echo back raw chunk
    UUIDs — more reliable across three different providers than
    depending on JSON mode being implemented identically by all of
    them, which isn't something to assume without testing against
    real keys.
"""

import asyncio
import re

from langchain_text_splitters import RecursiveCharacterTextSplitter

from app.core.config import settings
from app.services import cache, embeddings, llm_router, vector_store
from app.services.extraction import extract_pages

# Character-based, not token-based: RecursiveCharacterTextSplitter's
# tiktoken variant needs a one-time download from openaipublic's blob
# storage, which some sandboxed/restricted networks (including the one
# this scaffold was built and tested in) can't reach. ~4 chars per token
# is a reasonable rule of thumb for English, so chunk_size_tokens=500
# becomes roughly 2000 characters — close enough that the RAG-quality
# difference is negligible against having zero extra dependencies.
_splitter = RecursiveCharacterTextSplitter(
    chunk_size=settings.chunk_size_tokens * 4,
    chunk_overlap=settings.chunk_overlap_tokens * 4,
)


def chunk_document(pages: list[tuple[int, str]]) -> list[dict]:
    """
    Chunks per page rather than across the whole concatenated document,
    so every chunk keeps a real page number for citations. Trade-off:
    a chunk can never span a page break, which can slice a sentence in
    half at the boundary — a quality issue, not a correctness one, and
    one to revisit in Sprint 7 if evaluation shows it actually hurts
    retrieval rather than just looking slightly odd.
    """
    chunks = []
    for page_number, text in pages:
        for piece in _splitter.split_text(text):
            chunks.append({"content": piece, "page_number": page_number})
    return chunks


class DocumentNotFound(Exception):
    """Raised for a document that doesn't exist *or* isn't owned by the
    caller — deliberately the same error either way; see get_document's
    docstring in vector_store.py for why that's not a corner cut."""


def create_document_record(file_name: str, owner_id: str) -> str:
    """
    Fast, synchronous — called directly from the upload request so the
    response can return a real document_id immediately, before any PDF
    processing happens. page_count is unknown at this point on purpose:
    getting it means calling extract_pages, which is exactly the work
    Sprint 5 exists to move off the request path. It's backfilled by
    process_document once extraction actually runs.
    """
    return vector_store.insert_document(file_name, "pdf", page_count=None, owner_id=owner_id)


async def process_document(document_id: str, pdf_bytes: bytes) -> None:
    """
    All of it — extraction, chunking, embedding, storage — run after the
    upload response has already been sent. This is what makes upload
    return immediately regardless of document size, which inline
    processing (Sprint 2-4's version) couldn't do.
    """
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
    """
    Synchronous, blocking, all-in-one-request version — kept for the test
    suite and any caller that genuinely wants to wait for completion
    rather than polling status. The upload endpoint itself no longer uses
    this directly; see create_document_record + process_document.
    """
    document_id = create_document_record(file_name, owner_id)
    await process_document(document_id, pdf_bytes)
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


async def answer_question(document_id: str, question: str, owner_id: str) -> dict:
    if vector_store.get_document(document_id, owner_id) is None:
        raise DocumentNotFound()

    cached = await cache.get_cached_answer(document_id, question)
    if cached is not None:
        return {**cached, "cached": True}

    query_embedding = await asyncio.to_thread(embeddings.embed_query, question)
    chunks = vector_store.similarity_search(query_embedding, document_id, settings.retrieval_top_k)

    if not chunks:
        return {"answer": "No content found for this document yet.", "cited_chunk_ids": [], "provider": "n/a"}

    messages = _build_prompt(question, chunks)
    result = await llm_router.chat_completion(messages)
    answer, cited_ids = _parse_sources(result["content"], chunks)
    cited_pages = sorted({c["page_number"] for c in chunks if c["id"] in cited_ids})

    response = {
        "answer": answer,
        "cited_chunk_ids": cited_ids,
        "cited_pages": cited_pages,
        "provider": result["provider"],
    }
    await cache.set_cached_answer(document_id, question, response)
    return response


# Long enough to comfortably hold "SOURCES: 1,2,3,4,5,6,7,8,9,10\n" — the
# tail we never want to flash on screen before we know whether it's really
# the citation marker or just coincidental text.
_CITATION_HOLDBACK_CHARS = 40


async def stream_answer(document_id: str, question: str, owner_id: str):
    """
    Yields SSE-ready dicts: {"type": "content", "delta": str} while the
    answer is arriving, then exactly one {"type": "done", ...} at the end.

    The tricky part this function exists to solve: the model's raw output
    ends with a "SOURCES: 1,3" line that citation parsing needs to see in
    full, but naive token-by-token streaming would flash that line on
    screen for a moment before any cleanup could run — parsing can't
    recognize the marker until it's seen the whole thing, by which point
    a naive version would already have shown it to the user.

    The fix: always hold back the last _CITATION_HOLDBACK_CHARS characters
    rather than yielding them immediately. Once the stream ends, whatever
    portion of the *final, cleaned* answer still hasn't been sent is
    computed directly (visible content is a strict prefix of the raw
    text), and only that gets yielded — the SOURCES line itself, being
    outside that prefix, never reaches the client at all.
    """
    if vector_store.get_document(document_id, owner_id) is None:
        yield {"type": "error", "message": "Document not found"}
        return

    cached = await cache.get_cached_answer(document_id, question)
    if cached is not None:
        # Already-computed answer — sent as a single chunk rather than
        # faking a token-by-token delay for something that's instant.
        yield {"type": "content", "delta": cached["answer"]}
        yield {
            "type": "done",
            "cited_chunk_ids": cached["cited_chunk_ids"],
            "cited_pages": cached["cited_pages"],
            "provider": cached["provider"],
            "cached": True,
        }
        return

    query_embedding = await asyncio.to_thread(embeddings.embed_query, question)
    chunks = vector_store.similarity_search(query_embedding, document_id, settings.retrieval_top_k)

    if not chunks:
        yield {"type": "content", "delta": "No content found for this document yet."}
        yield {"type": "done", "cited_chunk_ids": [], "cited_pages": [], "provider": "n/a"}
        return

    messages = _build_prompt(question, chunks)

    full_text = ""
    holdback = ""
    result_meta: dict = {}

    try:
        async for delta in llm_router.stream_chat_completion(messages, result_meta=result_meta):
            full_text += delta
            holdback += delta
            if len(holdback) > _CITATION_HOLDBACK_CHARS:
                release_len = len(holdback) - _CITATION_HOLDBACK_CHARS
                yield {"type": "content", "delta": holdback[:release_len]}
                holdback = holdback[release_len:]
    except llm_router.AllProvidersExhausted as exc:
        yield {"type": "error", "message": str(exc)}
        return

    answer, cited_ids = _parse_sources(full_text, chunks)

    streamed_so_far = len(full_text) - len(holdback)
    remainder = answer[streamed_so_far:]  # safe even if streamed_so_far > len(answer)
    if remainder:
        yield {"type": "content", "delta": remainder}

    cited_pages = sorted({c["page_number"] for c in chunks if c["id"] in cited_ids})

    await cache.set_cached_answer(document_id, question, {
        "answer": answer,
        "cited_chunk_ids": cited_ids,
        "cited_pages": cited_pages,
        "provider": result_meta.get("provider", "unknown"),
    })

    yield {
        "type": "done",
        "cited_chunk_ids": cited_ids,
        "cited_pages": cited_pages,
        "provider": result_meta.get("provider", "unknown"),
    }
