import logging
import os
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from types import SimpleNamespace

import httpx
from anthropic import NotFoundError
from fastapi.testclient import TestClient

from app.main import app
from services import test_analyzer


FAILURE = {
    "test_name": "synthetic failure",
    "file": "synthetic.spec.js",
    "line": 1,
    "error_message": "element not found",
    "stack_trace": "synthetic stack",
    "selector": "[data-testid='missing']",
    "page_url": "http://localhost:3000",
    "page_title": "synthetic page",
    "dom_context": {"button": 1},
    "status": "failed",
    "duration": 100,
}


def test_concurrent_analysis_initializes_one_client(monkeypatch):
    created = []

    def create_client():
        time.sleep(0.02)
        client = object()
        created.append(client)
        return client

    monkeypatch.setattr(test_analyzer, "_client", None)
    monkeypatch.setattr(test_analyzer, "Anthropic", create_client)
    with ThreadPoolExecutor(max_workers=8) as executor:
        clients = list(executor.map(lambda _: test_analyzer._get_client(), range(8)))
    assert len(created) == 1
    assert all(client is created[0] for client in clients)


def test_backend_starts_without_an_api_key():
    env = os.environ.copy()
    env.pop("ANTHROPIC_API_KEY", None)
    backend_dir = Path(__file__).resolve().parents[1]
    script = (
        "import dotenv; dotenv.load_dotenv = lambda *args, **kwargs: False; "
        "from app.main import app; print(app.title)"
    )
    result = subprocess.run(
        [sys.executable, "-c", script],
        cwd=backend_dir,
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 0, result.stderr


def test_analysis_returns_unavailable_without_an_api_key(monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    with TestClient(app) as client:
        response = client.post("/api/test/analyze-failure", json=FAILURE)
    assert response.status_code == 503
    assert "ANTHROPIC_API_KEY" in response.json()["detail"]


def test_analysis_endpoint_returns_structured_provider_response(monkeypatch, caplog):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "synthetic-key")
    response_text = (
        '{"root_cause":"Element missing","suggestions":["Check the selector"],'
        '"confidence":8,"reasoning":"Synthetic result"}'
    )

    def create(**kwargs):
        assert "synthetic failure" in kwargs["messages"][0]["content"]
        assert '"button": 1' in kwargs["messages"][0]["content"]
        return SimpleNamespace(
            content=[SimpleNamespace(text=response_text)],
            usage=SimpleNamespace(input_tokens=42, output_tokens=17),
        )

    monkeypatch.setattr(
        test_analyzer, "_get_client",
        lambda: SimpleNamespace(messages=SimpleNamespace(create=create)),
    )
    with caplog.at_level(logging.INFO, logger=test_analyzer.logger.name):
        with TestClient(app) as client:
            response = client.post("/api/test/analyze-failure", json=FAILURE)
    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True
    assert data["analysis"]["analysis"]["root_cause"] == "Element missing"
    assert data["analysis"]["analysis"]["confidence"] == "8/10"
    assert "token usage: input=42 output=17" in caplog.text


def test_missing_model_fallback_is_identified_as_mock(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "synthetic-key")

    def create(**kwargs):
        raise NotFoundError(
            "model not found",
            response=httpx.Response(
                404, request=httpx.Request("POST", "https://api.anthropic.com/v1/messages")
            ),
            body=None,
        )

    monkeypatch.setattr(
        test_analyzer, "_get_client",
        lambda: SimpleNamespace(messages=SimpleNamespace(create=create)),
    )
    with TestClient(app) as client:
        response = client.post("/api/test/analyze-failure", json=FAILURE)
    assert response.status_code == 200
    assert "[MOCK RESPONSE]" in response.json()["analysis"]["analysis"]["reasoning"]


def test_non_404_provider_error_does_not_return_mock_analysis(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "synthetic-key")

    def create(**kwargs):
        raise RuntimeError("provider authentication failed")

    monkeypatch.setattr(
        test_analyzer, "_get_client",
        lambda: SimpleNamespace(messages=SimpleNamespace(create=create)),
    )
    with TestClient(app) as client:
        response = client.post("/api/test/analyze-failure", json=FAILURE)
    assert response.status_code == 500
    assert "provider authentication failed" in response.json()["detail"]
