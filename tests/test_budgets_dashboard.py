from __future__ import annotations

from datetime import date

from app.agent.understand import shift_period
from tests.conftest import transaction_payload


def test_budget_upsert_and_actual_status(make_client):
    _, client = make_client()
    period = date.today().strftime("%Y-%m")
    assert client.post("/api/transactions", json=transaction_payload(amount="80.00", category="Food")).status_code == 200
    budget = client.post("/api/budgets", json={"period": period, "category": "Food", "limit": "100.00"})
    assert budget.status_code == 200
    first = budget.json()
    assert first["spent"] == 80.0 and first["remaining"] == 20.0 and first["status"] == "warning"
    updated = client.post("/api/budgets", json={"period": period, "category": "Food", "limit": "75.00"})
    assert updated.json()["id"] == first["id"]
    assert updated.json()["status"] == "exceeded"
    assert client.get(f"/api/budgets?period={period}").json()["items"][0]["percent"] > 100
    assert client.delete(f"/api/budgets/{first['id']}").json() == {"ok": True}
    assert client.delete(f"/api/budgets/{first['id']}").status_code == 404
    assert client.post("/api/budgets", json={"period": "2026-00", "category": "Food", "limit": 100}).status_code == 422
    assert client.post("/api/budgets", json={"period": period, "category": "Other", "limit": "1.234"}).status_code == 422


def test_dashboard_and_comparison_exclude_income_from_expenses(make_client):
    _, client = make_client()
    current = date.today().strftime("%Y-%m")
    previous = shift_period(current, -1)
    today = date.today().isoformat()
    _, previous_month = map(int, previous.split("-"))
    previous_year = int(previous[:4])
    previous_date = date(previous_year, previous_month, 10).isoformat()
    client.post("/api/transactions", json=transaction_payload(description="Current meal", amount="50.25", category="Food", transaction_date=today))
    client.post("/api/transactions", json=transaction_payload(description="Salary", amount="1000.00", transaction_type="income", category="Salary", transaction_date=today))
    client.post("/api/transactions", json=transaction_payload(description="Prior food", amount="20.00", category="Food", transaction_date=previous_date))
    dashboard = client.get(f"/api/dashboard?period={current}").json()
    assert dashboard["expenses"] == 50.25 and dashboard["income"] == 1000.0
    assert dashboard["balance"] == 949.75
    assert sum(item["amount"] for item in dashboard["categories"]) == 50.25
    assert len(dashboard["trend"]) == 7
    assert dashboard["change_percent"] == 151.25
    compare = client.post("/api/agent/query", json={"query": "Compare my spending with last month", "period": current})
    assert compare.status_code == 200
    result = compare.json()
    assert result["intent"] == "month_comparison" and result["verified"] is True
    data = result["results"]["compare_months"]
    assert data["current_expenses"] == 50.25 and data["previous_expenses"] == 20.0
    assert "incomplete" in data["note"]
    assert [item["step"] for item in result["trace"]] == ["understand", "plan", "execute", "verify", "respond"]
