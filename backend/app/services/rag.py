"""
The core RAG pipeline. Deliberately left unimplemented — this is Sprint
2's build, and it's the part worth understanding by hand rather than
scaffolding for you.

Before writing chunk_document/embed_chunks, you should be able to
answer (from Sprint 1, week 1's notebook exercise):
  - Why does chunk size/overlap change retrieval quality?
  - Why does cosine similarity work as a relevance proxy for embeddings?

If you can't yet, that's the signal to go do the notebook exercise
first rather than start here.
"""

from app.models.schemas import DocumentChunk


def chunk_document(text: str, chunk_size: int = 500, overlap: int = 50) -> list[str]:
    """TODO (Sprint 2): split `text` into overlapping chunks of ~chunk_size tokens."""
    raise NotImplementedError("Sprint 2")


async def embed_chunks(chunks: list[str]) -> list[list[float]]:
    """TODO (Sprint 2): call an embedding model, store vectors in Supabase pgvector."""
    raise NotImplementedError("Sprint 2")


async def retrieve(query: str, document_id: str, top_k: int = 5) -> list[DocumentChunk]:
    """TODO (Sprint 2): embed `query`, run a pgvector similarity search scoped to document_id."""
    raise NotImplementedError("Sprint 2")


def build_prompt(query: str, chunks: list[DocumentChunk]) -> list[dict]:
    """
    TODO (Sprint 2): construct the messages list for llm_router.chat_completion(),
    instructing the model to answer only from `chunks` and to cite chunk IDs
    it actually used — that citation discipline is what the frontend's
    citedChunkIds field renders as "source page" links.
    """
    raise NotImplementedError("Sprint 2")
