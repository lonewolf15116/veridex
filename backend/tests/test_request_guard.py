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


def test_private_quota_keys_and_idle_cleanup(monkeypatch):
    from app.api.v1 import routes_critique as routes
    from app.services import builder
    import time

    monkeypatch.setattr(routes, "_ip_buckets", {})
    monkeypatch.setattr(routes, "_refine_buckets", {})
    monkeypatch.setattr(builder, "_used", {})
    key = routes._counter_id("192.0.2.1")
    assert key == routes._counter_id("192.0.2.1")
    assert key != routes._counter_id("192.0.2.2")
    assert "192.0.2.1" not in key
    now = time.monotonic()
    for buckets in (routes._ip_buckets, routes._refine_buckets):
        buckets[key] = [now - 3601, now]
        buckets["inactive"] = [now - 3602]
    builder._used.update(old=time.time() - 10, current=time.time() + 600)
    routes.purge_expired()
    assert routes._ip_buckets == routes._refine_buckets == {key: [now]}
    assert list(builder._used) == ["current"]


def test_unused_refinement_check_keeps_no_identifier(monkeypatch):
    from app.api.v1 import routes_critique as routes
    monkeypatch.setattr(routes, "_refine_buckets", {})
    routes._check_refinement_limit("unused")
    assert not routes._refine_buckets


def test_cleanup_lifecycle():
    import asyncio
    async def exercise():
        before = asyncio.all_tasks()
        async with main.lifespan(main.app):
            task, = asyncio.all_tasks() - before
            await asyncio.sleep(0)
            assert not task.done()
        assert task.cancelled()
    asyncio.run(exercise())
