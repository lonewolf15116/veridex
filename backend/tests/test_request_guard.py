import os
os.environ.setdefault("OPENAI_API_KEY", "placeholder")

from fastapi.testclient import TestClient
from app import main

client = TestClient(main.app)
path = "/api/v1/critique/stream"


def test_health_headers_and_private_docs():
    response = client.get("/health")
    assert response.json() == {"status": "ok"}
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert client.get("/openapi.json").status_code == 404


def test_browser_access():
    for origin in ("https://www.veridex.fyi", "https://veridex.fyi"):
        response = client.options(path, headers={"Origin": origin,
            "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type"})
        assert response.headers["access-control-allow-origin"] == origin
        assert "access-control-allow-credentials" not in response.headers
    assert client.post(path, json={}, headers={"Origin": "https://example.org"}).status_code == 403


def test_body_limit_and_media_type():
    assert client.post(path, content=b"test").status_code == 415
    response = client.post(path, content=iter([b"x" * main.MAX_BYTES, b"x"]),
                           headers={"Content-Type": "application/json"})
    assert response.status_code == 413


def test_validation_redaction():
    response = client.post(path, json={"strategy_doc": "private-note"})
    assert response.status_code == 422
    assert "private-note" not in response.text


def test_busy_response(monkeypatch):
    monkeypatch.setattr(main, "MAX_ACTIVE", 0)
    assert client.post(path, json={}).status_code == 429
    assert client.get("/health").status_code == 200
