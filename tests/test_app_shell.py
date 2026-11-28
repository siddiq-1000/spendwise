from __future__ import annotations

import app.api.dashboard as dashboard_api


def test_pages_render_the_frontend_owned_template_with_page_context(make_client):
    _, client = make_client()
    for path, page in (("/", "dashboard"), ("/transactions", "transactions"), ("/budgets", "budgets"), ("/assistant", "assistant"), ("/insights", "insights")):
        response = client.get(path)
        assert response.status_code == 200
        assert f'data-page="{page}"' in response.text


def test_unexpected_server_errors_do_not_expose_tracebacks(make_client, monkeypatch):
    _, client = make_client(raise_server_exceptions=False)

    def fail(_session, _period):
        raise RuntimeError("sensitive internal failure marker")

    monkeypatch.setattr(dashboard_api, "dashboard", fail)
    response = client.get("/api/dashboard")
    assert response.status_code == 500
    assert response.json() == {"detail": "Something went wrong while processing the request. Please retry."}
    assert "sensitive internal failure marker" not in response.text
    assert "Traceback" not in response.text
