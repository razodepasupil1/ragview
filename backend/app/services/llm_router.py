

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
    providers: list[Provider] = [
        Provider(
            "gemini",
            "https://generativelanguage.googleapis.com/v1beta/openai",
            settings.gemini_api_key,
            "gemini-3.6-flash",
)
    ]

    if settings.groq_api_key:
        providers.append(
            Provider(
                "groq",
                "https://api.groq.com/openai/v1",
                settings.groq_api_key,
                "llama-3.3-70b-versatile",
            )
        )

    if settings.cerebras_api_key:
        providers.append(
            Provider(
                "cerebras",
                "https://api.cerebras.ai/v1",
                settings.cerebras_api_key,
                "llama3.1-8b",
            )
        )

    return providers
print([
    (p.name, bool(p.api_key), p.base_url, p.model)
    for p in _providers()
])

class AllProvidersExhausted(Exception):
    pass


async def chat_completion(
    messages: list[dict], temperature: float = 0.3, response_format: dict | None = None
) -> dict:
    errors: list[str] = []

    async with httpx.AsyncClient(timeout=30.0) as client:
        for provider in _providers():
            if not provider.api_key:
                continue

            payload = {"model": provider.model, "messages": messages, "temperature": temperature}
            if response_format:
                payload["response_format"] = response_format

            try:
                url = f"{provider.base_url.rstrip('/')}/chat/completions"

                response = await client.post(
                    url,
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
        if errors
        else "No provider API keys are configured — check your .env"
    )
