"""
Reads and writes against the schema in supabase/schema.sql, using the
SERVICE ROLE key — which bypasses RLS entirely. That means every
function here that touches a specific user's data takes an explicit
owner_id and filters by it in the query itself; that filtering, not the
RLS policies in schema.sql, is what actually isolates users. See the
long comment in schema.sql for why both still matter.
"""

from supabase import Client, create_client

from app.core.config import settings


_client: Client | None = None


def get_client() -> Client:
    """
    Cached as a module-level singleton, created once. The earlier version
    called create_client() fresh on every single database operation —
    every insert, every select — which meant recreating the underlying
    HTTP connection pool from scratch each time instead of reusing one.
    Found by reviewing this file specifically because of the sprint
    plan's own warning that a connection pool is usually the first thing
    to break under load; couldn't be proven with a real load test against
    an actual Supabase project in this sandbox, but the fix is correct
    regardless of what a load test would have shown.
    """
    global _client
    if not settings.supabase_url or not settings.supabase_service_key:
        raise RuntimeError("SUPABASE_URL / SUPABASE_SERVICE_KEY are not set in .env")
    if _client is None:
        _client = create_client(settings.supabase_url, settings.supabase_service_key)
    return _client


def insert_document(file_name: str, fmt: str, page_count: int, owner_id: str) -> str:
    client = get_client()
    result = (
        client.table("documents")
        .insert({
            "owner_id": owner_id,
            "file_name": file_name,
            "format": fmt,
            "page_count": page_count,
            "status": "processing",
        })
        .execute()
    )
    return result.data[0]["id"]


def set_document_status(document_id: str, status: str) -> None:
    # No owner_id filter needed: only called from ingest_document, right
    # after this same process already created the row (see rag.py) —
    # there's no caller-supplied document_id here to have gotten wrong.
    get_client().table("documents").update({"status": status}).eq("id", document_id).execute()


def set_document_page_count(document_id: str, page_count: int) -> None:
    get_client().table("documents").update({"page_count": page_count}).eq("id", document_id).execute()


def insert_chunks(document_id: str, chunks: list[dict]) -> None:
    """chunks: [{"content": str, "page_number": int, "embedding": list[float]}, ...]"""
    if not chunks:
        return
    rows = [{"document_id": document_id, **chunk} for chunk in chunks]
    get_client().table("chunks").insert(rows).execute()


def similarity_search(query_embedding: list[float], document_id: str, top_k: int) -> list[dict]:
    """
    No owner_id parameter — callers (rag.py's answer_question/stream_answer)
    are required to call get_document(document_id, owner_id) and confirm
    it returns non-None *before* reaching this, so ownership is already
    established by the time retrieval happens. Threading owner_id through
    here too would just be a second check of the same thing, and two
    checks that are supposed to agree are also two places to accidentally
    let them disagree.
    """
    result = get_client().rpc(
        "match_chunks",
        {
            "query_embedding": query_embedding,
            "match_document_id": document_id,
            "match_count": top_k,
        },
    ).execute()
    return result.data


def get_document(document_id: str, owner_id: str) -> dict | None:
    """
    Filtered by owner_id, not just id — a document that exists but isn't
    yours returns the same None as a document that doesn't exist at all.
    That's deliberate: it means a wrong or guessed document_id gets a 404
    either way, rather than a 403 that would confirm to whoever's asking
    that the ID is real and just isn't theirs.
    """
    result = (
        get_client()
        .table("documents")
        .select("id, file_name, format, status, page_count, created_at, owner_id")
        .eq("id", document_id)
        .eq("owner_id", owner_id)
        .maybe_single()
        .execute()
    )
    return result.data if result else None


def list_documents(owner_id: str) -> list[dict]:
    result = (
        get_client()
        .table("documents")
        .select("id, file_name, format, status, page_count, created_at")
        .eq("owner_id", owner_id)
        .order("created_at", desc=True)
        .execute()
    )
    return result.data


def get_document_chunks(document_id: str) -> list[dict]:
    """
    All chunks for a document, in page order — used by quiz.py to build
    generation context, not by the RAG chat path (which uses the
    similarity-scored subset from match_chunks instead). No owner_id
    filter here by design: callers (quiz.py's generate_quiz/
    generate_flashcards) are only ever reached from routers that already
    called get_document(document_id, owner_id) first — same pattern as
    similarity_search.
    """
    result = (
        get_client()
        .table("chunks")
        .select("content, page_number")
        .eq("document_id", document_id)
        .order("page_number")
        .execute()
    )
    return result.data


def insert_flashcards(rows: list[dict]) -> list[dict]:
    if not rows:
        return []
    result = get_client().table("flashcards").insert(rows).execute()
    return result.data


def get_due_flashcards(owner_id: str, limit: int = 20) -> list[dict]:
    from datetime import date

    result = (
        get_client()
        .table("flashcards")
        .select("id, document_id, front, back, source_page, ease_factor, interval_days, repetitions, next_review_date")
        .eq("owner_id", owner_id)
        .lte("next_review_date", date.today().isoformat())
        .order("next_review_date")
        .limit(limit)
        .execute()
    )
    return result.data


def get_flashcard(flashcard_id: str, owner_id: str) -> dict | None:
    result = (
        get_client()
        .table("flashcards")
        .select("id, owner_id, ease_factor, interval_days, repetitions")
        .eq("id", flashcard_id)
        .eq("owner_id", owner_id)
        .maybe_single()
        .execute()
    )
    return result.data if result else None


def update_flashcard_schedule(flashcard_id: str, ease_factor: float, interval_days: int, repetitions: int) -> None:
    from datetime import date, timedelta

    next_review = (date.today() + timedelta(days=interval_days)).isoformat()
    get_client().table("flashcards").update({
        "ease_factor": ease_factor,
        "interval_days": interval_days,
        "repetitions": repetitions,
        "next_review_date": next_review,
    }).eq("id", flashcard_id).execute()
