from datetime import date

import pytest

from tests.conftest import transaction_payload


@pytest.mark.parametrize("query", [
    "How much did I earn this month?",
    "What is my income this month?",
    "What is my net balance this month?",
    "How much money do I have left this month?",
])
def test_income_expenses_and_net_flow_are_grounded_not_bank_balance(make_client, query):
    _, client = make_client()
    client.post("/api/transactions", json=transaction_payload(description="Income", amount="200.15", transaction_type="income", category="Salary"))
    client.post("/api/transactions", json=transaction_payload(description="Food", amount="20.10", category="Food"))
    result = client.post("/api/agent/query", json={"query": query, "period": date.today().strftime("%Y-%m")}).json()
    assert result["verified"] is True
    assert result["tools"] == ["calculate_monthly_summary"]
    assert "recorded expenses are ₹20.10" in result["answer"]
    assert "recorded income is ₹200.15" in result["answer"]
    assert "net flow (income minus expenses) is ₹180.05" in result["answer"]
    assert "not your bank balance" in result["answer"]


def test_net_flow_can_be_negative_without_claiming_funds_available(make_client):
    _, client = make_client()
    client.post("/api/transactions", json=transaction_payload(amount="20.00", category="Food"))
    result = client.post("/api/agent/query", json={"query": "What is my net balance this month?", "period": date.today().strftime("%Y-%m")}).json()
    assert result["verified"] is True
    assert "₹-20.00" in result["answer"]
    assert "not your bank balance" in result["answer"]


def test_confirmed_sample_dataset_is_available_to_the_same_account_agent(make_client):
    _, client = make_client()
    assert client.get("/api/meta").json()["demo_count"] == 0
    assert client.post("/api/demo/reset", json={"confirm": True}).status_code == 200
    period = date.today().strftime("%Y-%m")
    dashboard = client.get("/api/dashboard", params={"period": period}).json()
    result = client.post("/api/agent/query", json={"query": "What is my net balance this month?", "period": period}).json()
    assert result["verified"] is True
    summary = result["results"]["calculate_monthly_summary"]
    assert summary["income"] == dashboard["income"] == 65000
    assert summary["expenses"] == dashboard["expenses"]
    assert round((summary["income"] - summary["expenses"]) * 100) == round(dashboard["balance"] * 100)
    assert dashboard["demo_count"] > 0
