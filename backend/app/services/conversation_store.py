from app.core.database import connect


def get_or_create_conversation(document_id: str, owner_id: str) -> str:
    with connect() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO conversations (owner_id, document_id)
                VALUES (%s, %s)
                ON CONFLICT (owner_id, document_id) DO UPDATE
                SET updated_at = conversations.updated_at
                RETURNING id
                """,
                (owner_id, document_id),
            )
            return str(cursor.fetchone()[0])


def get_history(document_id: str, owner_id: str, limit: int = 20) -> list[dict]:
    with connect() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT m.role, m.content
                FROM conversation_messages m
                JOIN conversations c ON c.id = m.conversation_id
                WHERE c.owner_id = %s AND c.document_id = %s
                ORDER BY m.created_at DESC
                LIMIT %s
                """,
                (owner_id, document_id, limit),
            )
            rows = cursor.fetchall()
    return [{"role": role, "content": content} for role, content in reversed(rows)]


def append_messages(document_id: str, owner_id: str, messages: list[dict]) -> None:
    conversation_id = get_or_create_conversation(document_id, owner_id)
    with connect() as connection:
        with connection.cursor() as cursor:
            cursor.executemany(
                """
                INSERT INTO conversation_messages (conversation_id, role, content)
                VALUES (%s, %s, %s)
                """,
                [
                    (conversation_id, message["role"], message["content"])
                    for message in messages
                ],
            )
