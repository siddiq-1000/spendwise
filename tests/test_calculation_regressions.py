from datetime import date

import pytest

from app.agent.understand import shift_period
from tests.conftest import transaction_payload


def test_forecast_uses_calendar_spacing_and_requested_target(make_client):
    _, client = make_client()
    current = date.today().strftime("%Y-%m")
    # A month is intentionally missing. Observations follow +10 per calendar month.
    for offset, amount in [(-5, "100.00"), (-3, "120.00"), (-1, "140.00")]:
        period = shift_period(current, offset)
        year, month = map(int, period.split("-"))
        response = client.post("/api/transactions", json=transaction_payload(
            amount=amount, transaction_date=date(year, month, 2).isoformat(),
        ))
        assert response.status_code == 200
    forecast = client.get(f"/api/analysis/forecast?period={current}").json()
    assert forecast["history_months"] == 3
    assert forecast["target_period"] == shift_period(current, 1)
    # Target is two calendar months after the final observation, not the next row.
    assert forecast["prediction"] == pytest.approx(160.00)


def test_saving_prompt_uses_budget_utilization_not_spending_share(make_client):
    _, client = make_client()
    period = date.today().strftime("%Y-%m")
    for category, amount in [("Food", "90.00"), ("Transport", "10.00")]:
        client.post("/api/transactions", json=transaction_payload(category=category, amount=amount))
    client.post("/api/budgets", json={"period": period, "category": "Food", "limit": "100.00"})
    answer = client.post("/api/agent/query", json={"query": "Suggest ways to save money", "period": period}).json()
    assert answer["verified"] is True
    assert "90.0% of its monthly limit" in answer["answer"]
    # Distinguish 90%-of-budget from a different share of all expenses.
    client.post("/api/transactions", json=transaction_payload(category="Transport", amount="100.00"))
    answer = client.post("/api/agent/query", json={"query": "Suggest ways to save money", "period": period}).json()
    assert "90.0% of its monthly limit" in answer["answer"]
