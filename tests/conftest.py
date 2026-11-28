from __future__ import annotations

from datetime import date
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.auth import Principal, current_principal
from app.database import seed_demo_data
from app.main import create_app
from app.models import Account


@pytest.fixture
def make_client(tmp_path: Path):
    clients = []

    def factory(*, seed_demo: bool = False, db_path: Path | None = None, raise_server_exceptions: bool = True, owner: str = "test-account", authenticated: bool = True):
        path = db_path or tmp_path / f"case-{len(clients)}.sqlite"
        existed = path.exists()
        app = create_app(db_url=f"sqlite:///{path}")
        if authenticated:
            app.dependency_overrides[current_principal] = lambda: Principal(owner, "Test account")
        client = TestClient(app, raise_server_exceptions=raise_server_exceptions, headers={"X-Spendwise-Request": "1", "X-Spendwise-Owner": owner})
        client.__enter__()
        raw_factory = app.state.session_factory

        def scoped_factory():
            session = raw_factory()
            session.info["owner_id"] = owner
            return session

        # Test-only DI and internal database sessions; production has no fake identity.
        app.state.session_factory = scoped_factory
        if authenticated:
            with scoped_factory() as session:
                if session.get(Account, owner) is None:
                    session.add(Account(id=owner, name="Test account"))
                    session.commit()
                if seed_demo and not existed:
                    seed_demo_data(session)
                    session.commit()
        clients.append(client)
        return app, client

    yield factory
    for client in clients:
        client.__exit__(None, None, None)


def transaction_payload(*, description: str = "Groceries", amount: str = "12.34", transaction_type: str = "expense", category: str = "", transaction_date: str | None = None):
    return {"description": description, "amount": amount, "transaction_date": transaction_date or date.today().isoformat(), "category": category, "transaction_type": transaction_type, "merchant": "Local Shop", "notes": "test record"}
