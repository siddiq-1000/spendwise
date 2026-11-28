from __future__ import annotations

from datetime import date, timedelta

from sqlalchemy import select

from app.models import Transaction


def test_csv_import_reports_bad_rows_and_saves_good_rows(make_client):
    app, client = make_client()
    future = (date.today() + timedelta(days=1)).isoformat()
    content = (
        "description,amount,transaction_date,transaction_type,category\n"
        f"Coffee shop,125.50,{date.today().isoformat()},expense,\n"
        f"Bad amount,1.005,{date.today().isoformat()},expense,Food\n"
        f"Future purchase,2.00,{future},expense,Food\n"
    )
    response = client.post("/api/transactions/import", files={"file": ("rows.csv", content, "text/csv")})
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["imported"] == 1 and data["total_rows"] == 3
    assert [item["row"] for item in data["errors"]] == [3, 4]
    with app.state.session_factory() as session:
        imported = session.scalars(select(Transaction)).all()
        assert len(imported) == 1
        assert imported[0].amount_paise == 12550
        assert imported[0].category == "Food" and imported[0].category_source == "suggested"


def test_csv_required_columns_and_upload_caps(make_client):
    _, client = make_client()
    missing = client.post("/api/transactions/import", files={"file": ("missing.csv", "description,amount\nA,2\n", "text/csv")})
    assert missing.status_code == 422 and "transaction_date" in missing.json()["detail"]
    too_large = client.post("/api/transactions/import", files={"file": ("large.csv", b"x" * (1024 * 1024 + 1), "text/csv")})
    assert too_large.status_code == 413


def test_csv_rejects_more_than_5000_rows_without_partial_import(make_client):
    app, client = make_client()
    header = "description,amount,transaction_date\n"
    row = f"Purchase,1.00,{date.today().isoformat()}\n"
    response = client.post("/api/transactions/import", files={"file": ("too-many.csv", (header + row * 5001).encode(), "text/csv")})
    assert response.status_code == 413
    with app.state.session_factory() as session:
        assert session.scalar(select(Transaction.id)) is None


def test_csv_malformed_quote_reports_row_and_keeps_valid_rows(make_client):
    _, client = make_client()
    today = date.today().isoformat()
    content = (
        "description,amount,transaction_date\n"
        f'"Coffee"junk,12.00,{today}\n'
        f'"Tea, snacks",18.00,{today}\n'
    )
    response = client.post("/api/transactions/import", files={"file": ("quotes.csv", content, "text/csv")})
    assert response.status_code == 200
    data = response.json()
    assert data["imported"] == 1 and data["total_rows"] == 2
    assert data["errors"][0]["row"] == 2
    assert "Malformed CSV quoting" in data["errors"][0]["error"]
    items = client.get("/api/transactions").json()["items"]
    assert [item["description"] for item in items] == ["Tea, snacks"]


def test_csv_unclosed_quote_is_not_silently_imported(make_client):
    _, client = make_client()
    response = client.post("/api/transactions/import", files={"file": (
        "unclosed.csv", 'description,amount,transaction_date\n"Unclosed,12.00,2025-01-01', "text/csv",
    )})
    assert response.status_code == 200
    assert response.json()["imported"] == 0
    assert response.json()["errors"][0]["row"] == 2
