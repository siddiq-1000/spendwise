from __future__ import annotations

import copy
import sqlite3
from datetime import date
from uuid import uuid4

from sqlalchemy import select

from app.api.recovery import checksum
from app.models import AgentRun, Transaction
from tests.conftest import transaction_payload


def operation(*, entity="transaction", sync_id=None, base_revision=0, action="upsert", data=None, op_id=None):
    return {"op_id": op_id or str(uuid4()), "entity": entity, "sync_id": sync_id or str(uuid4()), "action": action, "base_revision": base_revision, "data": data if data is not None else transaction_payload()}


def test_private_apis_require_a_real_session_and_custom_mutation_header(make_client):
    _, client = make_client(authenticated=False)
    for url in ("/api/meta", "/api/transactions", "/api/budgets", "/api/dashboard", "/api/analysis/forecast", "/api/sync", "/api/data/export", "/api/data/recovery"):
        assert client.get(url).status_code == 401, url
    assert client.post("/api/agent/query", json={"query": "total", "period": "2026-11"}).status_code == 401
    assert client.get("/api/health").status_code == 200
    client.headers.pop("x-spendwise-request")
    assert client.post("/api/transactions", json=transaction_payload()).status_code == 403


def test_every_account_query_and_mutation_is_scoped(make_client, tmp_path):
    path = tmp_path / "shared.sqlite"
    app_a, a = make_client(db_path=path, owner="account-a")
    _, b = make_client(db_path=path, owner="account-b")
    period = date.today().strftime("%Y-%m")
    created = a.post("/api/transactions", json=transaction_payload(amount="90.01")).json()
    budget_a = a.post("/api/budgets", json={"period": period, "category": "Food", "limit": "100.00"}).json()
    assert b.get("/api/meta").json()["total_count"] == 0
    assert b.get("/api/transactions").json()["items"] == []
    assert b.get("/api/dashboard").json()["expenses"] == 0
    assert b.get("/api/budgets").json()["items"] == []
    assert b.put(f"/api/transactions/{created['id']}", json=transaction_payload()).status_code == 404
    assert b.delete(f"/api/transactions/{created['id']}").status_code == 404
    assert b.delete(f"/api/budgets/{budget_a['id']}").status_code == 404
    assert b.get("/api/analysis/anomalies").json()["items"] == []
    answer = b.post("/api/agent/query", json={"query": "How much did I spend this month?", "period": period}).json()
    assert answer["results"]["calculate_monthly_summary"]["expenses"] == 0
    own_budget = b.post("/api/budgets", json={"period": period, "category": "Food", "limit": "200.00"})
    assert own_budget.status_code == 200
    b.post("/api/demo/reset", json={"confirm": True})
    b.request("DELETE", "/api/demo", json={"confirm": True})
    assert a.get("/api/meta").json()["total_count"] == 1
    assert a.get("/api/data/export").json()["transactions"][0]["data"]["amount"] == "90.01"
    assert b.get("/api/sync").json()["transactions"] == [] or all(row["is_demo"] for row in b.get("/api/sync").json()["transactions"])
    with app_a.state.session_factory() as session:
        assert list(session.scalars(select(AgentRun))) == []  # B's agent history is not visible to A.


def test_sync_retry_conflict_delete_and_cross_account_uuid(make_client, tmp_path):
    path = tmp_path / "sync.sqlite"
    _, a = make_client(db_path=path, owner="a")
    _, b = make_client(db_path=path, owner="b")
    op = operation(data=transaction_payload(amount="12.34"))
    first = a.post("/api/sync", json={"operations": [op]}).json()
    assert first["results"][0]["status"] == "applied"
    row = first["results"][0]["record"]
    assert row["revision"] == 1 and row["amount_paise"] == 1234
    retry = a.post("/api/sync", json={"operations": [op]}).json()
    assert retry["results"] == first["results"]
    assert len(retry["snapshot"]["transactions"]) == 1
    assert retry["snapshot"]["version"] == first["snapshot"]["version"]
    assert b.get("/api/sync").json()["transactions"] == []
    copied_uuid = b.post("/api/sync", json={"operations": [op]}).json()
    assert copied_uuid["results"][0]["status"] == "applied"  # Same UUID scoped separately, not A's row.
    changed_id = {**op, "data": transaction_payload(amount="20.00")}
    assert a.post("/api/sync", json={"operations": [changed_id]}).status_code == 409
    stale = operation(sync_id=row["sync_id"], data=transaction_payload(amount="80"))
    assert a.post("/api/sync", json={"operations": [stale]}).json()["results"][0]["status"] == "conflict"
    delete = operation(sync_id=row["sync_id"], base_revision=1, action="delete", data={})
    removed = a.post("/api/sync", json={"operations": [delete]}).json()
    assert removed["results"][0]["record"]["is_deleted"] is True
    assert removed["results"][0]["record"]["revision"] == 2
    assert a.get("/api/transactions").json()["total"] == 0
    assert a.get("/api/dashboard").json()["expenses"] == 0
    assert a.post("/api/sync", json={"operations": [operation(sync_id=row["sync_id"], base_revision=1)]}).json()["results"][0]["status"] == "conflict"


def test_sync_invalid_batch_rolls_back_and_natural_budget_key_conflicts(make_client):
    _, client = make_client()
    good = operation()
    bad = operation(data=transaction_payload(amount="-5"))
    assert client.post("/api/sync", json={"operations": [good, bad]}).status_code == 422
    assert client.get("/api/meta").json()["total_count"] == 0
    period = date.today().strftime("%Y-%m")
    budget = operation(entity="budget", data={"period": period, "category": "Overall", "limit": "100"})
    assert client.post("/api/sync", json={"operations": [budget]}).json()["results"][0]["status"] == "applied"
    duplicate = operation(entity="budget", data=budget["data"])
    assert client.post("/api/sync", json={"operations": [duplicate]}).json()["results"][0]["status"] == "conflict"


def test_restore_validation_preview_replacement_and_pre_restore_recovery(make_client, tmp_path):
    path = tmp_path / "restore.sqlite"
    _, client = make_client(db_path=path, owner="a")
    _, other = make_client(db_path=path, owner="b")
    row = client.post("/api/transactions", json=transaction_payload(amount="12.34")).json()
    original = client.get("/api/data/export").json()
    corrupt = copy.deepcopy(original)
    corrupt["transactions"][0]["data"]["amount"] = "999.00"
    assert client.post("/api/data/restore/preview", json={"backup": corrupt}).status_code == 422
    assert other.post("/api/data/restore/preview", json={"backup": original}).status_code == 422
    invalid = copy.deepcopy(original)
    invalid["transactions"][0]["data"]["amount"] = "-1"
    invalid["checksum"] = checksum(invalid)
    assert client.post("/api/data/restore/preview", json={"backup": invalid}).status_code == 422
    preview = client.post("/api/data/restore/preview", json={"backup": original}).json()
    client.post("/api/transactions", json=transaction_payload(description="Added later", amount="88"))
    assert client.post("/api/data/restore/confirm", json={"token": preview["token"], "confirm": True}).status_code == 409
    preview = client.post("/api/data/restore/preview", json={"backup": original}).json()
    assert client.get("/api/meta").json()["total_count"] == 2  # Preview is non-mutating.
    restored = client.post("/api/data/restore/confirm", json={"token": preview["token"], "confirm": True})
    assert restored.status_code == 200, restored.text
    assert client.get("/api/meta").json()["total_count"] == 1
    assert client.get("/api/transactions").json()["items"][0]["amount"] == 12.34
    assert client.get("/api/transactions").json()["items"][0]["revision"] > row["revision"]
    assert client.post("/api/data/restore/confirm", json={"token": preview["token"], "confirm": True}).status_code == 409
    recovery_id = restored.json()["recovery_id"]
    assert other.get(f"/api/data/recovery/{recovery_id}").status_code == 404
    recovery = client.get(f"/api/data/recovery/{recovery_id}").json()
    assert len(recovery["transactions"]) == 2
    recovery_preview = client.post("/api/data/restore/preview", json={"backup": recovery}).json()
    assert client.post("/api/data/restore/confirm", json={"token": recovery_preview["token"], "confirm": True}).status_code == 200
    assert client.get("/api/meta").json()["total_count"] == 2


def test_legacy_rows_are_not_claimed_by_first_account(make_client, tmp_path):
    path = tmp_path / "legacy.sqlite"
    with sqlite3.connect(path) as connection:
        connection.execute("CREATE TABLE transactions (id INTEGER PRIMARY KEY, description TEXT)")
        connection.execute("INSERT INTO transactions (description) VALUES ('Unclaimed legacy row')")
    _, client = make_client(db_path=path, owner="first-account")
    assert client.get("/api/meta").json()["total_count"] == 0
    assert client.get("/api/data/export").json()["transactions"] == []
    with sqlite3.connect(path) as connection:
        assert connection.execute("SELECT description FROM transactions").fetchone()[0] == "Unclaimed legacy row"


def test_failed_replace_rolls_back_every_change_and_keeps_preview_reusable(make_client):
    _, client = make_client()
    period = date.today().strftime("%Y-%m")
    client.post("/api/transactions", json=transaction_payload(amount="42.42"))
    client.post("/api/budgets", json={"period": period, "category": "Food", "limit": "100"})
    original = client.get("/api/data/export").json()
    altered = copy.deepcopy(original)
    altered["transactions"][0]["data"]["amount"] = "99.99"
    altered["budgets"][0]["data"]["category"] = "Shopping"  # Same UUID, incompatible identity.
    altered["checksum"] = checksum(altered)
    preview = client.post("/api/data/restore/preview", json={"backup": altered}).json()
    assert client.post("/api/data/restore/confirm", json={"token": preview["token"], "confirm": True}).status_code == 422
    after = client.get("/api/data/export").json()
    assert after["transactions"] == original["transactions"]
    assert after["budgets"] == original["budgets"]
    assert client.get("/api/data/recovery").json()["items"] == []


def test_csv_import_does_not_leak_to_other_accounts(make_client, tmp_path):
    path = tmp_path / "import-scope.sqlite"
    _, a = make_client(db_path=path, owner="a")
    _, b = make_client(db_path=path, owner="b")
    csv = f"description,amount,transaction_date\nMy lunch,20.01,{date.today().isoformat()}\n".encode()
    assert a.post("/api/transactions/import", files={"file": ("mine.csv", csv, "text/csv")}).json()["imported"] == 1
    assert a.get("/api/dashboard").json()["expenses"] == 20.01
    assert b.get("/api/dashboard").json()["expenses"] == 0
    assert b.get("/api/data/export").json()["transactions"] == []


def test_identical_concurrent_retries_apply_exactly_once(make_client):
    from concurrent.futures import ThreadPoolExecutor

    _, client = make_client()
    op = operation()
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(lambda _: client.post("/api/sync", json={"operations": [op]}), range(2)))
    assert all(response.status_code == 200 for response in responses)
    assert responses[0].json()["results"] == responses[1].json()["results"]
    assert client.get("/api/meta").json()["total_count"] == 1


def test_expected_account_binding_rejects_stale_tab_queue_before_writes(make_client, tmp_path):
    path = tmp_path / "account-binding.sqlite"
    _, a = make_client(db_path=path, owner="a")
    _, b = make_client(db_path=path, owner="b")
    stale_a_operation = operation()
    # Session belongs to B, while the intended account of this queue is A.
    response = b.post("/api/sync", json={"operations": [stale_a_operation]}, headers={"X-Spendwise-Owner": "a"})
    assert response.status_code == 401
    assert b.get("/api/meta").json()["total_count"] == 0
    assert a.get("/api/meta").json()["total_count"] == 0
    assert b.get("/api/sync", headers={"X-Spendwise-Owner": "a"}).status_code == 401
    b.headers.pop("x-spendwise-owner")
    assert b.post("/api/transactions", json=transaction_payload()).status_code == 403
