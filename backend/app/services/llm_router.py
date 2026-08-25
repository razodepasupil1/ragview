"""
Tries each free-tier LLM provider in order; falls through to the next on
a rate limit instead of failing the request. Real working code, not a
Sprint 2 stub — it's infrastructure, not the RAG feature you're meant to
learn by building.
"""

from dataclasses import dataclass
from typing import AsyncIterator

import httpx
import json

from app.core.config import settings


@dataclass
class Provider:
    name: str
    base_url: str
    api_key: str
    model: str


def _providers() -> list[Provider]:
    return [
        Provider("gemini", "https://generativelanguage.googleapis.com/v1beta/openai",
                  settings.gemini_api_key, "gemini-2.5-flash"),
        Provider("groq", "https://api.groq.com/openai/v1",
                  settings.groq_api_key, "llama-3.3-70b-versatile"),
        Provider("cerebras", "https://api.cerebras.ai/v1",
                  settings.cerebras_api_key, "llama-3.3-70b"),
    ]


class AllProvidersExhausted(Exception):
    pass


async def chat_completion(
    messages: list[dict], temperature: float = 0.3, response_format: dict | None = None
) -> dict:
    """Returns {"content": str, "provider": str}."""
    errors: list[str] = []

    async with httpx.AsyncClient(timeout=30.0) as client:
        for provider in _providers():
            if not provider.api_key:
                continue

            payload = {"model": provider.model, "messages": messages, "temperature": temperature}
            if response_format:
                payload["response_format"] = response_format

            try:
                response = await client.post(
                    f"{provider.base_url}/chat/completions",
                    headers={"Authorization": f"Bearer {provider.api_key}"},
                    json=payload,
                )
                if response.status_code == 429:
                    errors.append(f"{provider.name}: rate-limited")
                    continue

                response.raise_for_status()
                data = response.json()
                return {
                    "content": data["choices"][0]["message"]["content"],
                    "provider": provider.name,
                }
            except httpx.HTTPError as exc:
                errors.append(f"{provider.name}: {exc}")
                continue

    raise AllProvidersExhausted(
        "Every configured provider failed or is rate-limited: " + "; ".join(errors)
        or "No provider API keys are configured — check your .env"
    )


async def stream_chat_completion(
    messages: list[dict], temperature: float = 0.3, result_meta: dict | None = None
) -> AsyncIterator[str]:
    """
    Yields content deltas as they arrive. If `result_meta` is passed, it's
    mutated in place with {"provider": name} the moment the first real
    token arrives — an async generator can't cleanly return a value
    alongside its yields, so this is the plain way to get the provider
    name back out to the caller once streaming finishes.

    Fallback only applies *before* the first token of a response has
    been yielded. Once a provider has started streaming real content to
    the caller, a mid-stream failure just ends the generator instead of
    silently retrying on another provider — retrying at that point would
    either duplicate content the caller already forwarded to the user,
    or silently drop it, and both are worse than a clean stop.
    """
    errors: list[str] = []

    for provider in _providers():
        if not provider.api_key:
            continue

        started = False
        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                async with client.stream(
                    "POST",
                    f"{provider.base_url}/chat/completions",
                    headers={"Authorization": f"Bearer {provider.api_key}"},
                    json={
                        "model": provider.model,
                        "messages": messages,
                        "temperature": temperature,
                        "stream": True,
                    },
                ) as response:
                    if response.status_code == 429:
                        errors.append(f"{provider.name}: rate-limited")
                        continue

                    response.raise_for_status()

                    async for line in response.aiter_lines():
                        if not line.startswith("data: "):
                            continue
                        data = line[len("data: "):].strip()
                        if data == "[DONE]":
                            break
                        chunk = json.loads(data)
                        delta = chunk["choices"][0]["delta"].get("content")
                        if delta:
                            if not started and result_meta is not None:
                                result_meta["provider"] = provider.name
                            started = True
                            yield delta
            return  # this provider completed the response successfully
        except httpx.HTTPError as exc:
            if started:
                raise  # partial content already reached the caller — don't retry
            errors.append(f"{provider.name}: {exc}")
            continue

    raise AllProvidersExhausted(
        "Every configured provider failed or is rate-limited: " + "; ".join(errors)
        or "No provider API keys are configured — check your .env"
    )
