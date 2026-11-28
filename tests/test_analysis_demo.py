from __future__ import annotations

from datetime import date
from pathlib import Path

from app.agent.understand import shift_period
from app.models import Transaction
from tests.conftest import transaction_payload


def test_forecast_requires_three_complete_observed_months_and_excludes_current(make_client):
    _, client = make_client()
    current = date.today().strftime("%Y-%m")
    for offset, amount in [(-3, "100.00"), (-2, "120.00"), (-1, "140.00"), (0, "9999.00")]:
        period = shift_period(current, offset)
        year, month = map(int, period.split("-"))
        client.post("/api/transactions", json=transaction_payload(description="History", amount=amount, category="Food", transaction_date=date(year, month, 2).isoformat()))
    data = client.get(f"/api/analysis/forecast?period={current}").json()
    assert data["history_months"] == 3
    assert data["prediction"] is not None and data["target_period"] == shift_period(current, 1)
    assert [item["period"] for item in data["history"]] == [shift_period(current, -3), shift_period(current, -2), shift_period(current, -1)]
    assert "not a confidence interval" in data["note"]
    assert data["range"]["low"] <= data["prediction"] <= data["range"]["high"]


def test_forecast_returns_null_with_too_little_observed_history(make_client):
    _, client = make_client()
    current = date.today().strftime("%Y-%m")
    for offset in (-2, -1):
        period = shift_period(current, offset)
        year, month = map(int, period.split("-"))
        client.post("/api/transactions", json=transaction_payload(amount="50.00", transaction_date=date(year, month, 2).isoformat()))
    data = client.get(f"/api/analysis/forecast?period={current}").json()
    assert data["prediction"] is None and data["range"] is None
    assert data["history_months"] == 2


def test_anomaly_endpoint_states_method_and_empty_month_evidence(make_client):
    _, client = make_client()
    period = date.today().strftime("%Y-%m")
    data = client.get(f"/api/analysis/anomalies?period={period}").json()
    assert isinstance(data["items"], list) and data["method"] and data["note"]
    assert "No expense transactions" in data["note"]


def test_isolation_forest_requires_robust_category_evidence(make_client):
    app, client = make_client()
    today = date.today()
    prior = shift_period(today.strftime("%Y-%m"), -1)
    year, month = map(int, prior.split("-"))
    history_date = date(year, month, 10)
    with app.state.session_factory() as session:
        for index in range(30):
            session.add(Transaction(description=f"Ordinary meal {index}", amount_paise=100_000 + index * 100, transaction_type="expense", category="Food", transaction_date=history_date, merchant="", notes="", category_source="user", is_demo=False))
        session.add(Transaction(description="Exceptional restaurant bill", amount_paise=100_000_000, transaction_type="expense", category="Food", transaction_date=today, merchant="", notes="", category_source="user", is_demo=False))
        session.commit()
    result = client.get(f"/api/analysis/anomalies?period={today:%Y-%m}").json()
    assert "IsolationForest" in result["method"]
    assert any(item["description"] == "Exceptional restaurant bill" and "median" in item["reason"] for item in result["items"])


def test_demo_seed_clear_restart_and_reset_preserve_user_records(make_client, tmp_path: Path):
    db_path = tmp_path / "persistent.sqlite"
    _, client = make_client(seed_demo=True, db_path=db_path)
    today = date.today()
    meta = client.get("/api/meta").json()
    assert meta["demo_count"] > 0 and meta["total_count"] == meta["demo_count"]
    assert client.get("/api/health").json() == {"status": "ok", "agent": "deterministic-tool-agent", "database": "sqlite"}
    manifest = client.get("/manus-routes.json").json()
    assert [route["path"] for route in manifest["routes"]] == ["/", "/overview", "/transactions", "/budgets", "/assistant", "/insights", "/account"]
    sample = client.get("/static/sample.csv")
    assert sample.status_code == 200 and sample.headers["content-type"].startswith("text/csv")
    sample_dates = [line.split(",")[2] for line in sample.text.strip().splitlines()[1:]]
    assert all(date.fromisoformat(value) <= today for value in sample_dates)
    periods = {row["transaction_date"][:7] for row in client.get("/api/transactions?page_size=200").json()["items"] if row["is_demo"]}
    assert len(periods) == 7

    user_txn = client.post("/api/transactions", json=transaction_payload(description="My personal meal", amount="15.00")).json()
    period = today.strftime("%Y-%m")
    user_budget = client.post("/api/budgets", json={"period": period, "category": "Food", "limit": "200.00"}).json()
    assert user_budget["id"] and user_budget["is_demo"] is False
    cleared = client.request("DELETE", "/api/demo", json={"confirm": True})
    assert cleared.status_code == 200 and cleared.json()["deleted"] > 0
    assert client.get("/api/meta").json()["total_count"] == 1
    assert client.get(f"/api/budgets?period={period}").json()["items"][0]["id"] == user_budget["id"]

    _, client2 = make_client(seed_demo=True, db_path=db_path)
    assert client2.get("/api/meta").json()["demo_count"] == 0
    assert client2.get("/api/meta").json()["total_count"] == 1
    reset = client2.post("/api/demo/reset", json={"confirm": True})
    assert reset.status_code == 200 and reset.json()["demo_count"] > 0
    assert client2.get("/api/meta").json()["total_count"] == reset.json()["demo_count"] + 1
    assert client2.get("/api/transactions?search=personal").json()["items"][0]["id"] == user_txn["id"]
    assert client2.get(f"/api/budgets?period={period}").json()["items"][0]["id"] == user_budget["id"]
    assert client2.post("/api/demo/reset", json={"confirm": False}).status_code == 422


def test_template_environment_escapes_user_text(make_client):
    app, _ = make_client()
    assert app.state.templates.env.from_string("{{ value }}").render(value="<script>alert(1)</script>") == "&lt;script&gt;alert(1)&lt;/script&gt;"


def test_existing_empty_sqlite_database_is_not_treated_as_new(tmp_path: Path, make_client):
    import sqlite3

    db_path = tmp_path / "created-before-app.sqlite"
    with sqlite3.connect(db_path):
        pass
    _, client = make_client(seed_demo=True, db_path=db_path)
    assert client.get("/api/meta").json()["demo_count"] == 0


def test_demo_reset_does_not_revive_deleted_personal_budget_or_change_active_limit(make_client):
    from sqlalchemy import select
    from app.models import Budget

    app, client = make_client()
    period = date.today().strftime("%Y-%m")
    deleted = client.post("/api/budgets", json={"period": period, "category": "Food", "limit": "123.00"}).json()
    active = client.post("/api/budgets", json={"period": period, "category": "Transport", "limit": "456.00"}).json()
    assert client.delete(f"/api/budgets/{deleted['id']}").status_code == 200
    assert client.post("/api/demo/reset", json={"confirm": True}).status_code == 200
    with app.state.session_factory() as session:
        food = session.scalar(select(Budget).where(Budget.id == deleted["id"]).execution_options(include_deleted=True))
        assert food.is_deleted is True and food.is_demo is False and food.limit_paise == 12_300
    visible = client.get(f"/api/budgets?period={period}").json()["items"]
    assert not any(row["category"] == "Food" for row in visible)
    transport = next(row for row in visible if row["id"] == active["id"])
    assert transport["limit"] == 456.0 and transport["is_demo"] is False
