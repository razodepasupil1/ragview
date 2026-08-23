
from postgrest.exceptions import APIError
from supabase import Client, create_client

from app.core.config import settings


def ensure_schema() -> None:
    client = get_client()
    try:
        client.table("documents").select("id").limit(1).execute()
    except APIError as exc:
        message = str(exc)
        code = getattr(exc, "code", "")
        if "schema cache" in message.lower() or "public.documents" in message or code == "PGRST205":
            raise RuntimeError(
                "Missing Supabase schema: 'public.documents' was not found in the schema cache "
                f"(PGRST205). Run the SQL in supabase/schema.sql in the Supabase SQL editor before uploading files."
            ) from exc
        raise


def get_client() -> Client:
    if not settings.supabase_url or not settings.supabase_service_key:
        raise RuntimeError("SUPABASE_URL / SUPABASE_SERVICE_KEY are not set in .env")
    return create_client(settings.supabase_url, settings.supabase_service_key)


def insert_document(file_name: str, fmt: str, page_count: int) -> str:
    ensure_schema()
    client = get_client()
    result = (
        client.table("documents")
        .insert({"file_name": file_name, "format": fmt, "page_count": page_count, "status": "processing"})
        .execute()
    )
    return result.data[0]["id"]


def set_document_status(document_id: str, status: str) -> None:
    get_client().table("documents").update({"status": status}).eq("id", document_id).execute()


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
