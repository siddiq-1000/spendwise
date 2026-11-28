from __future__ import annotations

from datetime import date

import pytest

from tests.conftest import transaction_payload


def test_category_summary_raw_result_labels_unfiltered_income_scope(make_client):
    _, client = make_client()
    period = date.today().strftime("%Y-%m")
    client.post("/api/transactions", json=transaction_payload(description="Lunch", amount="20.00", category="Food"))
    client.post("/api/transactions", json=transaction_payload(description="Shoes", amount="80.00", category="Shopping"))
    client.post("/api/transactions", json=transaction_payload(description="Salary", amount="500.00", transaction_type="income", category="Salary"))

    filtered = client.post("/api/agent/query", json={"query": "How much did I spend on food this month?", "period": period}).json()
    summary = filtered["results"]["calculate_monthly_summary"]
    assert summary["expenses"] == 20.0 and summary["income"] == 500.0
    assert summary["expenses_scope"] == "selected_category_in_period"
    assert summary["income_scope"] == "all_categories_in_period"
    assert filtered["verified"] is True

    unfiltered = client.post("/api/agent/query", json={"query": "How much did I spend this month?", "period": period}).json()
    summary = unfiltered["results"]["calculate_monthly_summary"]
    assert summary["expenses"] == 100.0 and summary["income"] == 500.0
    assert summary["expenses_scope"] == "all_categories_in_period"
    assert summary["income_scope"] == "all_categories_in_period"


@pytest.mark.parametrize("query", [
    "How much did I spend in August 1899?",
    "How much did I spend in August 10000?",
    "Compare November 2025 with December 10000",
    "How much did I spend in March and April?",
    "How much did I spend on Monday?",
    "How much did I spend yesterday?",
    "How much did I spend on the previous day?",
    "How much did I spend this weekend?",
    "How much did I spend in the past 2 weeks?",
    "How much did I spend from November 1 to November 14?",
    "How much did I spend in 2026-10 and 2026-11?",
    "Compare 2026-10 with December 10000",
    "Compare 2026-01 with 2026-02 and 2026-03",
    "Compare December 2025 with January",
    "How much did I spend yesterday in November 2026?",
])
def test_unsupported_month_year_and_non_month_queries_clarify_without_tools(make_client, query):
    _, client = make_client()
    response = client.post("/api/agent/query", json={"query": query, "period": "2026-11"})
    assert response.status_code == 200
    result = response.json()
    assert result["tools"] == []
    assert result["results"] == {}
    assert result["verified"] is False
    assert result["answer"]


def test_forecast_beyond_december_9999_returns_422_not_500(make_client):
    _, client = make_client()
    response = client.get("/api/analysis/forecast?period=9999-12")
    assert response.status_code == 422
    assert "9999" in response.json()["detail"]

    valid_edge = client.get("/api/analysis/forecast?period=9999-11")
    assert valid_edge.status_code == 200
    assert valid_edge.json()["target_period"] == "9999-12"


def test_agent_forecast_upper_bound_clarifies_before_tool_execution(make_client):
    _, client = make_client()
    for query in ("Predict my expenses for next month", "Predict my expenses"):
        response = client.post("/api/agent/query", json={"query": query, "period": "9999-12"})
        assert response.status_code == 200
        result = response.json()
        assert result["tools"] == [] and result["results"] == {}
        assert result["verified"] is False
        assert "9999" in result["answer"]


@pytest.mark.parametrize("query,target", [("Predict expenses in December 9999", "9999-12"), ("Predict expenses in November 2025", "2025-11"), ("Forecast this month", "2026-11")])
def test_agent_forecast_explicit_month_is_target_not_following_month(make_client, query, target):
    _, client = make_client()
    response = client.post("/api/agent/query", json={"query": query, "period": "2026-11"})
    assert response.status_code == 200
    result = response.json()
    assert result["verified"] is True
    assert result["results"]["forecast_monthly_spending"]["target_period"] == target


def test_dashboard_1900_start_keeps_calendar_valid_internal_lookbacks(make_client):
    _, client = make_client()
    response = client.get("/api/dashboard?period=1900-01")
    assert response.status_code == 200
    periods = [item["period"] for item in response.json()["trend"]]
    assert periods[0] == "1899-07"
    assert periods[-1] == "1900-01"


def test_comparison_lower_bound_clarifies_without_running_an_out_of_contract_period(make_client):
    _, client = make_client()
    response = client.post("/api/agent/query", json={"query": "Compare with last month", "period": "1900-01"})
    assert response.status_code == 200
    assert response.json()["tools"] == []


def test_comparison_parses_year_before_named_months_without_dropping_year(make_client):
    from app.agent.planner import _explicit_comparison_periods

    assert _explicit_comparison_periods("compare 2024 november with 2025 december", 2026) == ("2024-11", "2025-12")
    assert _explicit_comparison_periods("compare 2025-3 with 2025-04", 2026) == ("2025-03", "2025-04")
