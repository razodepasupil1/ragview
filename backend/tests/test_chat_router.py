from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app
from app.services.llm_router import AllProvidersExhausted


class ChatRouterTests:
    def test_chat_returns_503_when_no_llm_provider_available(self):
        client = TestClient(app)
        with patch("app.routers.chat.answer_question", side_effect=AllProvidersExhausted("No provider API keys are configured — check your .env")):
            response = client.post(
                "/chat",
                json={"document_id": "9de5cfc1-09f5-4b4b-a464-36128b20dc7f", "question": "What is this document about?"},
            )

        assert response.status_code == 503
        assert "No provider API keys" in response.json()["detail"]
