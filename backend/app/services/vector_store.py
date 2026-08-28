
from supabase import Client, create_client

from app.core.config import settings


_client: Client | None = None


def get_client() -> Client:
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
    get_client().table("documents").update({"status": status}).eq("id", document_id).execute()


def set_document_page_count(document_id: str, page_count: int) -> None:
    get_client().table("documents").update({"page_count": page_count}).eq("id", document_id).execute()


def insert_chunks(document_id: str, chunks: list[dict]) -> None:
    if not chunks:
        return
    rows = [{"document_id": document_id, **chunk} for chunk in chunks]
    get_client().table("chunks").insert(rows).execute()


def similarity_search(query_embedding: list[float], document_id: str, top_k: int) -> list[dict]:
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


def delete_document(document_id: str, owner_id: str) -> bool:
    result = (
        get_client()
        .table("documents")
        .delete()
        .eq("id", document_id)
        .eq("owner_id", owner_id)
        .execute()
    )
    return bool(result.data)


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
