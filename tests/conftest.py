from __future__ import annotations

from datetime import date
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import create_app


@pytest.fixture

def make_client(tmp_path: Path):
    clients = []

    def factory(*, seed_demo: bool = False, db_path: Path | None = None, raise_server_exceptions: bool = True):
        path = db_path or tmp_path / f"case-{len(clients)}.sqlite"
        app = create_app(db_url=f"sqlite:///{path}", seed_demo=seed_demo)
        client = TestClient(app, raise_server_exceptions=raise_server_exceptions)
        client.__enter__()
        clients.append(client)
        return app, client

    yield factory
    for client in clients:
        client.__exit__(None, None, None)


def transaction_payload(*, description: str = "Groceries", amount: str = "12.34", transaction_type: str = "expense", category: str = "", transaction_date: str | None = None):
    return {
        "description": description,
        "amount": amount,
        "transaction_date": transaction_date or date.today().isoformat(),
        "category": category,
        "transaction_type": transaction_type,
        "merchant": "Local Shop",
        "notes": "test record",
    }
