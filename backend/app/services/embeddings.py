"""
Embeddings run locally via fastembed rather than through a hosted API,
deliberately: a document upload can generate hundreds of chunks, so this
is the highest-volume call in the whole system. Keeping it off the
Gemini/Groq/Cerebras free-tier budget entirely — instead of competing
with actual chat generation for the same rate limits — matters more
here than it would for a low-volume call.

Trade-off, stated plainly: the first call downloads ~130MB of model
weights from Hugging Face and caches them locally forever after. That
needs normal internet access once; it does not need an API key, and it
never rate-limits no matter how many users upload documents.

EMBEDDING_DIM must match the `vector(384)` column in supabase/schema.sql
— if you change the model, update both.
"""

from fastembed import TextEmbedding

EMBEDDING_DIM = 384
_MODEL_NAME = "BAAI/bge-small-en-v1.5"

_model: TextEmbedding | None = None


def _get_model() -> TextEmbedding:
    global _model
    if _model is None:
        _model = TextEmbedding(model_name=_MODEL_NAME)
    return _model


def embed_texts(texts: list[str]) -> list[list[float]]:
    """Synchronous and CPU-bound — see rag.py for how this is kept off the event loop."""
    if not texts:
        return []
    vectors = _get_model().embed(texts)
    return [v.tolist() for v in vectors]


def embed_query(text: str) -> list[float]:
    return embed_texts([text])[0]
