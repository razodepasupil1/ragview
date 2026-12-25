from datetime import date, timedelta

import psycopg2
from pgvector import Vector
from psycopg2.extras import execute_values, RealDictCursor

from app.core.database import connect


def insert_document(
    file_name: str,
    fmt: str,
    page_count: int | None,
    owner_id: str,
) -> str:
    with connect() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO documents (owner_id, file_name, format, page_count, status)
                VALUES (%s, %s, %s, %s, 'processing')
                RETURNING id
                """,
                (owner_id, file_name, fmt, page_count),
            )
            return str(cursor.fetchone()[0])


def set_document_status(document_id: str, status: str) -> None:
    with connect() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                "UPDATE documents SET status = %s WHERE id = %s",
                (status, document_id),
            )


def set_document_page_count(document_id: str, page_count: int) -> None:
    with connect() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                "UPDATE documents SET page_count = %s WHERE id = %s",
                (page_count, document_id),
            )


def insert_chunks(document_id: str, chunks: list[dict]) -> None:
    if not chunks:
        return
    rows = [
        (
            document_id,
            chunk["content"],
            chunk["page_number"],
            Vector(chunk["embedding"]),
        )
        for chunk in chunks
    ]
    with connect() as connection:
        with connection.cursor() as cursor:
            execute_values(
                cursor,
                """
                INSERT INTO chunks (document_id, content, page_number, embedding)
                VALUES %s
                """,
                rows,
            )


def similarity_search(
    query_embedding: list[float],
    document_id: str,
    top_k: int,
) -> list[dict]:
    with connect() as connection:
        with connection.cursor(cursor_factory=RealDictCursor) as cursor:
            cursor.execute(
                """
                SELECT id, content, page_number
                FROM chunks
                WHERE document_id = %s
                ORDER BY embedding <=> %s::vector
                LIMIT %s
                """,
                (document_id, Vector(query_embedding), top_k),
            )
            return [dict(row) | {"id": str(row["id"])} for row in cursor.fetchall()]


def get_document(document_id: str, owner_id: str) -> dict | None:
    with connect() as connection:
        with connection.cursor(cursor_factory=RealDictCursor) as cursor:
            cursor.execute(
                """
                SELECT id, file_name, format, status, page_count, created_at, owner_id
                FROM documents
                WHERE id = %s AND owner_id = %s
                """,
                (document_id, owner_id),
            )
            row = cursor.fetchone()
            return dict(row) | {"id": str(row["id"])} if row else None


def delete_document(document_id: str, owner_id: str) -> bool:
    with connect() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                "DELETE FROM documents WHERE id = %s AND owner_id = %s",
                (document_id, owner_id),
            )
            return cursor.rowcount > 0


def list_documents(owner_id: str) -> list[dict]:
    with connect() as connection:
        with connection.cursor(cursor_factory=RealDictCursor) as cursor:
            cursor.execute(
                """
                SELECT id, file_name, format, status, page_count, created_at
                FROM documents
                WHERE owner_id = %s
                ORDER BY created_at DESC
                """,
                (owner_id,),
            )
            return [dict(row) | {"id": str(row["id"])} for row in cursor.fetchall()]


def get_document_chunks(document_id: str) -> list[dict]:
    with connect() as connection:
        with connection.cursor(cursor_factory=RealDictCursor) as cursor:
            cursor.execute(
                """
                SELECT content, page_number
                FROM chunks
                WHERE document_id = %s
                ORDER BY page_number
                """,
                (document_id,),
            )
            return [dict(row) for row in cursor.fetchall()]


def insert_flashcards(rows: list[dict]) -> list[dict]:
    if not rows:
        return []
    values = [
        (
            row["owner_id"],
            row["document_id"],
            row["front"],
            row["back"],
            row.get("source_page"),
            row.get("ease_factor", 2.5),
            row.get("interval_days", 0),
            row.get("repetitions", 0),
            row.get("next_review_date", date.today()),
        )
        for row in rows
    ]
    with connect() as connection:
        with connection.cursor(cursor_factory=RealDictCursor) as cursor:
            execute_values(
                cursor,
                """
                INSERT INTO flashcards
                    (owner_id, document_id, front, back, source_page, ease_factor,
                     interval_days, repetitions, next_review_date)
                VALUES %s
                RETURNING *
                """,
                values,
            )
            return [dict(row) | {"id": str(row["id"])} for row in cursor.fetchall()]


def get_due_flashcards(owner_id: str, limit: int = 20) -> list[dict]:
    with connect() as connection:
        with connection.cursor(cursor_factory=RealDictCursor) as cursor:
            cursor.execute(
                """
                SELECT id, document_id, front, back, source_page, ease_factor,
                       interval_days, repetitions, next_review_date
                FROM flashcards
                WHERE owner_id = %s AND next_review_date <= %s
                ORDER BY next_review_date
                LIMIT %s
                """,
                (owner_id, date.today(), limit),
            )
            return [dict(row) | {"id": str(row["id"])} for row in cursor.fetchall()]


def get_flashcard(flashcard_id: str, owner_id: str) -> dict | None:
    with connect() as connection:
        with connection.cursor(cursor_factory=RealDictCursor) as cursor:
            cursor.execute(
                """
                SELECT id, owner_id, ease_factor, interval_days, repetitions
                FROM flashcards
                WHERE id = %s AND owner_id = %s
                """,
                (flashcard_id, owner_id),
            )
            row = cursor.fetchone()
            return dict(row) | {"id": str(row["id"])} if row else None


def update_flashcard_schedule(
    flashcard_id: str,
    ease_factor: float,
    interval_days: int,
    repetitions: int,
) -> None:
    next_review = date.today() + timedelta(days=interval_days)
    with connect() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                UPDATE flashcards
                SET ease_factor = %s, interval_days = %s, repetitions = %s,
                    next_review_date = %s
                WHERE id = %s
                """,
                (ease_factor, interval_days, repetitions, next_review, flashcard_id),
            )
