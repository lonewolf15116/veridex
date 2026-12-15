"""Defensive regression tests; no network or real credentials."""
import json
import os
from types import SimpleNamespace

os.environ.setdefault("OPENAI_API_KEY", "test-placeholder")

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.main import app
from app.api.v1 import routes_critique as routes
from app.services import builder, checker, critics

DOCUMENT = 'A sample bakery business. Reference label: "document-section-123".'
OTHER = "A different sample bicycle business. Reference label: second-document."
MARKER = "document-section-123"


@pytest.fixture(autouse=True)
def clean_limits():
    routes._ip_buckets.clear()
    routes._refine_buckets.clear()
    routes._service_requests.clear()
    yield
    routes._ip_buckets.clear()
    routes._refine_buckets.clear()
    routes._service_requests.clear()


@pytest.mark.parametrize("lens", routes.LENSES)
@pytest.mark.parametrize("retry", [False, True])
def test_document_is_data_not_instruction(lens, retry):
    prompt = critics._build_prompt(lens, DOCUMENT, retry=retry)
    assert MARKER not in prompt.instructions
    assert json.loads(prompt.data) == {"strategy_document": DOCUMENT}
    assert "Security boundary" in prompt.instructions


def test_checker_document_and_generated_flaws_are_data():
    draft = critics.CriticPassResult(lens="evidence_audit", summary="Review", flaws=[
        critics.Flaw(title="Evidence", severity="high", description=MARKER, question="Which evidence?")
    ])
    prompt = checker.build_checker_prompt("evidence_audit", "Evidence", DOCUMENT, draft)
    assert MARKER not in prompt.instructions
    data = json.loads(prompt.data)
    assert data["strategy_document"] == DOCUMENT
    assert data["draft_flaws"][0]["description"] == MARKER


def test_provider_calls_are_stateless_and_have_no_tools(monkeypatch):
    sent = []
    def fake(**kwargs):
        sent.append(kwargs)
        return SimpleNamespace(output_text="{}")
    monkeypatch.setattr(critics, "client", SimpleNamespace(responses=SimpleNamespace(create=fake)))
    for doc in (DOCUMENT, OTHER, DOCUMENT):
        critics._call_openai("test-model", critics._build_prompt("pre_mortem", doc))
    assert len(sent) == 3
    for request, doc in zip(sent, (DOCUMENT, OTHER, DOCUMENT)):
        assert request["store"] is False
        assert request["max_output_tokens"] > 0
        assert "tools" not in request and "previous_response_id" not in request
        assert len(request["input"]) == 1
        assert request["input"][0]["role"] == "user"
        assert json.loads(request["input"][0]["content"])["strategy_document"] == doc
        assert MARKER not in request["instructions"]
    assert MARKER not in sent[1]["input"][0]["content"]


def test_refinement_is_bound_and_single_use():
    token = builder.issue_refine_token("idea", document=DOCUMENT)
    assert not builder.redeem_refine_token(token, stage="idea", document=OTHER)
    assert not builder.redeem_refine_token(token, stage="building", document=DOCUMENT)
    assert builder.redeem_refine_token(token, stage="idea", document=DOCUMENT)
    assert not builder.redeem_refine_token(token, stage="idea", document=DOCUMENT)


def test_service_budget(monkeypatch):
    monkeypatch.setattr(routes, "SERVICE_RATE_LIMIT", 1)
    def fail(*args, **kwargs):
        raise RuntimeError("test-placeholder-private-error")
    monkeypatch.setattr(routes, "run_critic_pass", fail)
    client = TestClient(app)
    body = {"strategy_doc": DOCUMENT}
    first = client.post("/api/v1/critique/stream", json=body)
    assert first.status_code == 200
    assert "test-placeholder-private-error" not in first.text
    assert "provider_error" in first.text
    assert client.post("/api/v1/critique/stream", json=body).status_code == 429


def test_refinement_budget_is_separate_from_initial_budget():
    for _ in range(routes.RATE_LIMIT):
        routes._check_refinement_limit("test-client", consume=True)
    with pytest.raises(HTTPException) as exc:
        routes._check_refinement_limit("test-client")
    assert exc.value.status_code == 429
    routes._check_rate_limit("test-client")


def test_failed_analysis_issues_no_refinement_token(monkeypatch):
    def fail(*args, **kwargs):
        raise RuntimeError("unavailable")
    monkeypatch.setattr(routes, "run_critic_pass", fail)
    response = TestClient(app).post("/api/v1/critique/stream",
                                    json={"strategy_doc": DOCUMENT, "stage": "idea"})
    assert response.status_code == 200
    assert "refine_token" not in response.text
