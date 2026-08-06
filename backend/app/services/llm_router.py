"""
Tries each free-tier LLM provider in order; falls through to the next on
a rate limit instead of failing the request. This is genuinely working
code, not a Sprint 2 stub — it's infrastructure, not the RAG feature
you're meant to learn by building.

All three providers exposed here happen to speak the same OpenAI-style
chat-completions shape (Gemini via its OpenAI-compatibility endpoint,
Groq and Cerebras natively), which is what lets one function serve all
three instead of three separate SDKs and three separate response
parsers. That endpoint path is current as of mid-2026 — if it 404s,
check the provider's docs; API surfaces like this do shift.
"""

from dataclasses import dataclass

import httpx

from app.core.config import settings


@dataclass
class Provider:
    name: str
    base_url: str
    api_key: str
    model: str


def _providers() -> list[Provider]:
    # Order matters: best free daily volume first, fastest/highest-throughput
    # fallback second. Rebuilt per call so a rotated key takes effect
    # without a server restart.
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


async def chat_completion(messages: list[dict], temperature: float = 0.3) -> dict:
    """
    Returns {"content": str, "provider": str}. The provider name is worth
    logging — it's real evidence for your README's "how I handled rate
    limits" section, not just a debugging detail.
    """
    errors: list[str] = []

    async with httpx.AsyncClient(timeout=30.0) as client:
        for provider in _providers():
            if not provider.api_key:
                continue  # key not configured — skip rather than fail loudly

            try:
                response = await client.post(
                    f"{provider.base_url}/chat/completions",
                    headers={"Authorization": f"Bearer {provider.api_key}"},
                    json={
                        "model": provider.model,
                        "messages": messages,
                        "temperature": temperature,
                    },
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
