from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.core.auth import get_current_user_id
from app.services import quiz, vector_store

router = APIRouter(tags=["quiz"])


def _require_ownership(document_id: str, user_id: str) -> None:
    if vector_store.get_document(document_id, user_id) is None:
        raise HTTPException(404, "Document not found")


@router.post("/documents/{document_id}/quiz")
async def create_quiz(document_id: str, num_questions: int = 5, user_id: str = Depends(get_current_user_id)):
    _require_ownership(document_id, user_id)
    if not 1 <= num_questions <= 20:
        raise HTTPException(400, "num_questions must be between 1 and 20")
    try:
        result = await quiz.generate_quiz(document_id, num_questions)
    except Exception as exc:
        raise HTTPException(502, f"Quiz generation failed: {exc}")
    return result.model_dump()


@router.post("/documents/{document_id}/flashcards")
async def create_flashcards(document_id: str, num_cards: int = 10, user_id: str = Depends(get_current_user_id)):
    _require_ownership(document_id, user_id)
    if not 1 <= num_cards <= 30:
        raise HTTPException(400, "num_cards must be between 1 and 30")
    try:
        cards = await quiz.generate_flashcards(document_id, owner_id=user_id, num_cards=num_cards)
    except Exception as exc:
        raise HTTPException(502, f"Flashcard generation failed: {exc}")
    return {"flashcards": cards}


@router.get("/flashcards/due")
async def due_flashcards(limit: int = 20, user_id: str = Depends(get_current_user_id)):
    return vector_store.get_due_flashcards(user_id, limit=limit)


class ReviewRequest(BaseModel):
    quality: int  # 0-5, SM-2 scale


@router.post("/flashcards/{flashcard_id}/review")
async def review_flashcard(flashcard_id: str, body: ReviewRequest, user_id: str = Depends(get_current_user_id)):
    card = vector_store.get_flashcard(flashcard_id, user_id)
    if card is None:
        raise HTTPException(404, "Flashcard not found")

    try:
        new_state = quiz.sm2_update(
            body.quality,
            repetitions=card["repetitions"],
            ease_factor=card["ease_factor"],
            interval_days=card["interval_days"],
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc))

    vector_store.update_flashcard_schedule(flashcard_id, **new_state)
    return new_state
