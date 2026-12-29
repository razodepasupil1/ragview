from app.core.database import connect


def create_conversation(document_id: str, owner_id: str) -> str:
    with connect() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO conversations (owner_id, document_id)
                VALUES (%s, %s)
                RETURNING id
                """,
                (owner_id, document_id),
            )
            return str(cursor.fetchone()[0])


def get_history(
    document_id: str,
    owner_id: str,
    conversation_id: str | None = None,
    limit: int = 20,
) -> list[dict]:
    with connect() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT m.role, m.content
                FROM conversation_messages m
                JOIN conversations c ON c.id = m.conversation_id
                WHERE c.owner_id = %s AND c.document_id = %s
                  AND c.id = %s::uuid
                ORDER BY m.created_at DESC,
                         (m.role = 'assistant') DESC,
                         m.id DESC
                LIMIT %s
                """,
                (owner_id, document_id, conversation_id, limit),
            )
            rows = cursor.fetchall()
    return [{"role": role, "content": content} for role, content in reversed(rows)]


def append_messages(
    document_id: str,
    owner_id: str,
    messages: list[dict],
    conversation_id: str | None = None,
) -> str:
    conversation_id = conversation_id or create_conversation(document_id, owner_id)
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
            cursor.execute(
                "UPDATE conversations SET updated_at = NOW() WHERE id = %s",
                (conversation_id,),
            )
    return conversation_id


def list_conversations(document_id: str, owner_id: str) -> list[dict]:
    with connect() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT c.id, c.updated_at,
                       first.user_content, first.assistant_content
                FROM conversations c
                LEFT JOIN LATERAL (
                    SELECT
                        (SELECT content FROM conversation_messages
                         WHERE conversation_id = c.id AND role = 'user'
                         ORDER BY created_at ASC LIMIT 1) AS user_content,
                        (SELECT content FROM conversation_messages
                         WHERE conversation_id = c.id AND role = 'assistant'
                         ORDER BY created_at ASC LIMIT 1) AS assistant_content
                ) first ON true
                WHERE c.owner_id = %s AND c.document_id = %s
                ORDER BY c.updated_at DESC
                """,
                (owner_id, document_id),
            )
            rows = cursor.fetchall()
    return [
        {
            "id": str(conversation_id),
            "updated_at": updated_at.isoformat(),
            "question": question or "New conversation",
            "answer": answer or "",
        }
        for conversation_id, updated_at, question, answer in rows
    ]


def delete_conversation(
    document_id: str,
    owner_id: str,
    conversation_id: str,
) -> bool:
    with connect() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                DELETE FROM conversations
                WHERE id = %s::uuid
                  AND owner_id = %s
                  AND document_id = %s
                RETURNING id
                """,
                (conversation_id, owner_id, document_id),
            )
            return cursor.fetchone() is not None
