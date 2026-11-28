from __future__ import annotations

import app.api.dashboard as dashboard_api
import app.main as main_module


def test_pages_serve_only_the_public_frontend_shell(make_client, tmp_path, monkeypatch):
    dist = tmp_path / "public-build"
    dist.mkdir()
    html = '<!doctype html><html><title>Spendwise</title><div id="root">Public app shell</div></html>'
    (dist / "index.html").write_text(html)
    original = main_module.project_path
    monkeypatch.setattr(main_module, "project_path", lambda *parts: dist if parts == ("web", "dist") else original(*parts))
    _, client = make_client(seed_demo=True)
    for path in ("/", "/overview", "/transactions", "/budgets", "/assistant", "/insights", "/account"):
        response = client.get(path)
        assert response.status_code == 200
        assert response.text == html
        assert "Groceries and produce" not in response.text
        assert response.headers["cache-control"] == "no-cache"


def test_missing_frontend_build_returns_safe_preparation_message(make_client, tmp_path, monkeypatch):
    original = main_module.project_path
    monkeypatch.setattr(main_module, "project_path", lambda *parts: tmp_path / "not-built" if parts == ("web", "dist") else original(*parts))
    _, client = make_client()
    response = client.get("/")
    assert response.status_code == 503
    assert "No financial records are shown before sign-in" in response.text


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
