from __future__ import annotations

from datetime import date, timedelta

from sqlalchemy import select

from app.models import Transaction
from tests.conftest import transaction_payload


def test_transaction_crud_uses_paise_and_suggests_category(make_client):
    app, client = make_client()
    created = client.post("/api/transactions", json=transaction_payload(amount="10.25"))
    assert created.status_code == 200
    data = created.json()
    assert data["amount"] == 10.25
    assert data["category"] == "Food"
    assert data["category_source"] == "suggested"
    assert data["is_demo"] is False
    with app.state.session_factory() as session:
        record = session.get(Transaction, data["id"])
        assert record.amount_paise == 1025

    updated = client.put(f"/api/transactions/{data['id']}", json=transaction_payload(description="Books", amount="21.50", category="Education"))
    assert updated.status_code == 200
    assert updated.json()["category"] == "Education"
    assert updated.json()["category_source"] == "user"
    assert updated.json()["amount"] == 21.5
    assert client.delete(f"/api/transactions/{data['id']}").json() == {"ok": True}
    assert client.delete(f"/api/transactions/{data['id']}").status_code == 404


def test_money_date_and_category_validation(make_client):
    _, client = make_client()
    for amount in ("0", "-1.00", "1.001", "NaN", "Infinity"):
        response = client.post("/api/transactions", json=transaction_payload(amount=amount))
        assert response.status_code == 422, (amount, response.text)
    future = (date.today() + timedelta(days=1)).isoformat()
    assert client.post("/api/transactions", json=transaction_payload(transaction_date=future)).status_code == 422
    assert client.post("/api/transactions", json=transaction_payload(transaction_date="2026-02-30")).status_code == 422
    assert client.post("/api/transactions", json=transaction_payload(category="Crypto" )).status_code == 422
    assert client.get("/api/transactions?period=2026-13").status_code == 422


def test_filters_and_category_keyword_endpoint(make_client):
    _, client = make_client()
    current = date.today().isoformat()
    previous_month = date.today().replace(day=1)
    if previous_month.month == 1:
        previous_month = previous_month.replace(year=previous_month.year - 1, month=12)
    else:
        previous_month = previous_month.replace(month=previous_month.month - 1)
    assert client.post("/api/transactions", json=transaction_payload(description="Bus ticket", category="Transport", transaction_date=current)).status_code == 200
    assert client.post("/api/transactions", json=transaction_payload(description="Old grocery", category="Food", transaction_date=previous_month.isoformat())).status_code == 200
    response = client.get(f"/api/transactions?period={date.today():%Y-%m}&category=Transport&search=Bus&page=1&page_size=1")
    assert response.status_code == 200
    payload = response.json()
    assert payload["total"] == 1 and len(payload["items"]) == 1
    suggested = client.post("/api/categorize", json={"description": "Monthly metro pass"})
    assert suggested.json() == {"category": "Transport", "method": "keyword-rule"}
    assert client.post("/api/categorize", json={"description": " "}).status_code == 422
