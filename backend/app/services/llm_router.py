from typing import AsyncIterator

from openai import AsyncOpenAI

from app.core.config import settings


class AllProvidersExhausted(Exception):
    pass


def _client() -> AsyncOpenAI:
    if not settings.groq_api_key:
        raise AllProvidersExhausted("GROQ_API_KEY is not configured")
    return AsyncOpenAI(
        api_key=settings.groq_api_key,
        base_url=settings.groq_base_url,
    )


async def chat_completion(
    messages: list[dict],
    temperature: float = 0.3,
    response_format: dict | None = None,
) -> dict:
    try:
        response = await _client().chat.completions.create(
            model=settings.groq_model,
            messages=messages,
            temperature=temperature,
            response_format=response_format,
        )
    except Exception as exc:
        raise AllProvidersExhausted(f"Groq request failed: {exc}") from exc

    content = response.choices[0].message.content if response.choices else None
    if not content:
        raise AllProvidersExhausted("Groq returned an empty response")
    return {"content": content, "provider": "groq"}


async def stream_chat_completion(
    messages: list[dict],
    temperature: float = 0.3,
    result_meta: dict | None = None,
) -> AsyncIterator[str]:
    if result_meta is not None:
        result_meta["provider"] = "groq"

    try:
        stream = await _client().chat.completions.create(
            model=settings.groq_model,
            messages=messages,
            temperature=temperature,
            stream=True,
        )
        async for chunk in stream:
            if chunk.choices and chunk.choices[0].delta.content:
                yield chunk.choices[0].delta.content
    except Exception as exc:
        raise AllProvidersExhausted(f"Groq request failed: {exc}") from exc
