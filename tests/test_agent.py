from __future__ import annotations

from datetime import date

from tests.conftest import transaction_payload


def test_agent_uses_tools_and_reports_results(make_client):
    _, client = make_client()
    period = date.today().strftime("%Y-%m")
    client.post("/api/transactions", json=transaction_payload(description="Food lunch", amount="20.00", category="Food"))
    client.post("/api/transactions", json=transaction_payload(description="Pay", amount="200.00", transaction_type="income", category="Salary"))
    response = client.post("/api/agent/query", json={"query": "How much did I spend this month?", "period": period})
    assert response.status_code == 200
    result = response.json()
    assert result["intent"] == "monthly_summary" and result["tools"] == ["calculate_monthly_summary"]
    assert result["results"]["calculate_monthly_summary"]["expenses"] == 20.0
    assert result["results"]["calculate_monthly_summary"]["income"] == 200.0
    assert "expenses are ₹20.00" in result["answer"]
    assert result["verified"] is True


def test_agent_category_increase_selects_comparison_and_month_name_parses(make_client):
    _, client = make_client()
    current = date.today().strftime("%Y-%m")
    question = client.post("/api/agent/query", json={"query": "Why has food spending increased?", "period": current}).json()
    assert question["intent"] == "month_comparison" and question["tools"] == ["compare_months"]
    assert question["results"]["compare_months"]["current_expenses"] == 0
    named = client.post("/api/agent/query", json={"query": "How much did I spend in August 2025?", "period": current}).json()
    assert named["results"]["calculate_monthly_summary"]["period"] == "2025-08"


def test_agent_unsupported_request_clarifies_instead_of_assuming_dates(make_client):
    _, client = make_client()
    period = date.today().strftime("%Y-%m")
    questions = ("How much did I spend last year?", "Show me Monday's transactions", "Tell me a joke", "How much was spent on 2026-11-20?", "How much in Q1 2025?", "How much since March 2025?", "Show expenses for last 90 days")
    for query in questions:
        result = client.post("/api/agent/query", json={"query": query, "period": period}).json()
        assert result["tools"] == []
        assert result["results"] == {}
        assert result["verified"] is False
        assert result["answer"]
        assert result["trace"][-1]["step"] == "respond"


def test_agent_month_comparison_with_explicit_two_months(make_client):
    _, client = make_client()
    period = date.today().strftime("%Y-%m")
    for query, expected_current, expected_previous in (
        ("Compare October 2025 with September 2025", "2025-10", "2025-09"),
        ("Compare October with September 2025", "2025-10", "2025-09"),
        ("Compare from September 2025 to October 2025", "2025-10", "2025-09"),
    ):
        result = client.post("/api/agent/query", json={"query": query, "period": period}).json()
        compare = result["results"]["compare_months"]
        assert compare["current_period"] == expected_current
        assert compare["previous_period"] == expected_previous
        assert result["verified"] is True


def test_cross_year_comparison_requires_years(make_client):
    _, client = make_client()
    result = client.post("/api/agent/query", json={"query": "Compare December with January", "period": date.today().strftime("%Y-%m")}).json()
    assert result["tools"] == [] and result["verified"] is False
    assert "year" in result["answer"].casefold()


def test_agent_category_specific_total_filters_other_categories_and_income(make_client):
    _, client = make_client()
    period = date.today().strftime("%Y-%m")
    client.post("/api/transactions", json=transaction_payload(description="Food lunch", amount="20.00", category="Food"))
    client.post("/api/transactions", json=transaction_payload(description="Shopping", amount="80.00", category="Shopping"))
    client.post("/api/transactions", json=transaction_payload(description="Salary", amount="500.00", transaction_type="income", category="Salary"))
    result = client.post("/api/agent/query", json={"query": "How much did I spend on food this month?", "period": period}).json()
    summary = result["results"]["calculate_monthly_summary"]
    assert summary["category"] == "Food" and summary["expenses"] == 20.0
    assert result["verified"] is True and "Food expenses are ₹20.00" in result["answer"]


def test_agent_history_is_recent_and_scoped_to_the_authenticated_account(make_client, tmp_path):
    shared = tmp_path / "history.sqlite"
    _, client_a = make_client(owner="account-a", db_path=shared)
    _, client_b = make_client(owner="account-b", db_path=shared)
    period = date.today().strftime("%Y-%m")

    client_a.post("/api/agent/query", json={"query": "How much did I spend this month?", "period": period})
    client_b.post("/api/agent/query", json={"query": "Am I within my budget?", "period": period})

    history_a = client_a.get("/api/agent/history").json()["items"]
    history_b = client_b.get("/api/agent/history").json()["items"]
    assert len(history_a) == len(history_b) == 1
    assert history_a[0]["query"] == "How much did I spend this month?"
    assert history_a[0]["response_summary"]
    assert history_a[0]["tools"] == ["calculate_monthly_summary"]
    assert history_b[0]["query"] == "Am I within my budget?"
    assert client_a.get("/api/agent/history?limit=0").status_code == 422
    assert client_a.get("/api/agent/history?limit=51").status_code == 422
    client_a.post("/api/agent/query", json={"query": "Find unusual transactions", "period": period})
    latest = client_a.get("/api/agent/history?limit=1").json()["items"]
    assert len(latest) == 1
    assert latest[0]["query"] == "Find unusual transactions"
    assert client_b.get("/api/agent/history").json()["items"] == history_b


def test_agent_history_requires_a_verified_account(make_client):
    _, client = make_client(authenticated=False)
    assert client.get("/api/agent/history").status_code == 401
