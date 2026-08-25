"""
Quiz and flashcard generation, plus SM-2 spaced repetition scheduling.

Unlike documents/chat, quizzes are stateless — generated fresh from a
document's content each time, not stored. Flashcards are persisted,
because spaced repetition only means anything across sessions: the
whole point is scheduling a *future* review, which requires state to
still be there next time.
"""

import json

from pydantic import BaseModel, Field, ValidationError

from app.services import llm_router, vector_store


class QuizQuestionOut(BaseModel):
    question: str
    choices: list[str] = Field(min_length=4, max_length=4)
    correct_index: int = Field(ge=0, le=3)


class QuizOut(BaseModel):
    questions: list[QuizQuestionOut]


class FlashcardOut(BaseModel):
    front: str
    back: str
    source_page: int | None = None


class FlashcardsOut(BaseModel):
    flashcards: list[FlashcardOut]


# Concatenating every chunk keeps this simple, but risks a very long
# document blowing past a free-tier provider's per-request token limit —
# capped here rather than actually chunking-the-chunks, which would be
# real complexity for a problem that "use a shorter document, for now"
# solves at zero engineering cost.
_MAX_CONTEXT_CHARS = 12000


def _document_context(document_id: str) -> str:
    chunks = vector_store.get_document_chunks(document_id)
    text = "\n\n".join(f"(page {c['page_number']}) {c['content']}" for c in chunks)
    return text[:_MAX_CONTEXT_CHARS]


def _extract_json(text: str) -> dict:
    """Models sometimes wrap JSON in a code fence or add a sentence
    before/after despite instructions not to — take the outermost
    {...} span rather than assuming the whole response is clean JSON."""
    start, end = text.find("{"), text.rfind("}")
    if start == -1 or end == -1:
        raise ValueError("No JSON object found in model output")
    return json.loads(text[start : end + 1])


async def generate_quiz(document_id: str, num_questions: int = 5) -> QuizOut:
    context = _document_context(document_id)
    prompt = [
        {
            "role": "system",
            "content": (
                f"Generate exactly {num_questions} multiple-choice questions testing "
                "understanding of the material below. Reply with ONLY a JSON object, "
                'no other text, shaped exactly like: {"questions": [{"question": "...", '
                '"choices": ["...", "...", "...", "..."], "correct_index": 0}]}. '
                "Always exactly 4 choices. correct_index is 0-based."
                f"\n\nMaterial:\n{context}"
            ),
        },
    ]

    result = await llm_router.chat_completion(prompt, temperature=0.5)

    try:
        return QuizOut.model_validate(_extract_json(result["content"]))
    except (ValueError, ValidationError, json.JSONDecodeError):
        # One retry with a stricter nudge — cheap insurance against a
        # model that ignored the format instruction the first time,
        # without building a whole retry framework for a rare case.
        retry_prompt = prompt + [
            {"role": "user", "content": "That wasn't valid JSON matching the shape requested. Reply with ONLY the JSON object, nothing else."}
        ]
        result = await llm_router.chat_completion(retry_prompt, temperature=0.2)
        return QuizOut.model_validate(_extract_json(result["content"]))  # let it raise if this also fails


async def generate_flashcards(document_id: str, owner_id: str, num_cards: int = 10) -> list[dict]:
    context = _document_context(document_id)
    prompt = [
        {
            "role": "system",
            "content": (
                f"Generate exactly {num_cards} flashcards from the material below, each "
                "testing one discrete fact or concept. Reply with ONLY a JSON object, "
                'shaped exactly like: {"flashcards": [{"front": "question or term", '
                '"back": "answer or definition", "source_page": 3}]}. source_page is the '
                "page number the fact came from, or null if it's a synthesis across pages."
                f"\n\nMaterial:\n{context}"
            ),
        },
    ]

    result = await llm_router.chat_completion(prompt, temperature=0.5)

    try:
        parsed = FlashcardsOut.model_validate(_extract_json(result["content"]))
    except (ValueError, ValidationError, json.JSONDecodeError):
        retry_prompt = prompt + [
            {"role": "user", "content": "That wasn't valid JSON matching the shape requested. Reply with ONLY the JSON object, nothing else."}
        ]
        result = await llm_router.chat_completion(retry_prompt, temperature=0.2)
        parsed = FlashcardsOut.model_validate(_extract_json(result["content"]))

    rows = [
        {
            "document_id": document_id,
            "owner_id": owner_id,
            "front": card.front,
            "back": card.back,
            "source_page": card.source_page,
        }
        for card in parsed.flashcards
    ]
    return vector_store.insert_flashcards(rows)


# ---------------------------------------------------------------------
# SM-2 (SuperMemo 2) — a pure function on purpose: no I/O, no randomness,
# so it's trivial to test exhaustively and impossible for a database
# quirk to make it behave differently than the version that was tested.
# ---------------------------------------------------------------------

def sm2_update(quality: int, repetitions: int, ease_factor: float, interval_days: int) -> dict:
    """
    quality: 0-5, how well the card was recalled (standard SM-2 scale;
    <3 counts as a lapse regardless of how close to 3 it was).
    Returns the new {repetitions, ease_factor, interval_days}.
    """
    if not 0 <= quality <= 5:
        raise ValueError("quality must be 0-5")

    if quality < 3:
        return {"repetitions": 0, "ease_factor": ease_factor, "interval_days": 1}

    if repetitions == 0:
        new_interval = 1
    elif repetitions == 1:
        new_interval = 6
    else:
        new_interval = round(interval_days * ease_factor)

    new_ease = ease_factor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
    new_ease = max(1.3, new_ease)  # SM-2's floor — below this, reviews would never converge

    return {"repetitions": repetitions + 1, "ease_factor": new_ease, "interval_days": new_interval}
