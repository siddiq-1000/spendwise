"""Explicit synthetic app_meta marker probe, not a user-data migration or backup.

Run from the project root with its virtualenv. Requires managed DATABASE_URL.
Use create, verify after a managed restart, and cleanup. Never prints the DSN.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import sys
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from sqlalchemy import delete, text
from app.config import database_url
from app.database import make_engine, make_session_factory
from app.models import AppMeta


def timestamp() -> str:
    return datetime.now(timezone.utc).isoformat()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["create", "verify", "cleanup"])
    parser.add_argument("--receipt", type=Path, required=True)
    parser.add_argument("--process-id", type=int)
    parser.add_argument("--generation", type=int)
    args = parser.parse_args()
    engine = make_engine(database_url())
    if engine.dialect.name != "mysql":
        engine.dispose()
        raise SystemExit("This probe requires the managed MySQL backend, not staged SQLite.")
    factory = make_session_factory(engine)
    try:
        if args.action == "create":
            if args.receipt.exists():
                raise SystemExit("Receipt already exists; refuse to overwrite an active marker.")
            key = "validation_persistence_" + uuid4().hex
            value = "synthetic-only-restart-probe:" + uuid4().hex
            with engine.begin() as connection:
                tls = connection.execute(text("SHOW STATUS LIKE 'Ssl_cipher'")).first()
                assert tls and tls[1], "TLS must be active"
                version = connection.execute(text("SELECT VERSION()")).scalar()
            with factory() as session:
                assert session.get(AppMeta, "account_schema_v1") is not None
                assert session.get(AppMeta, key) is None
                session.add(AppMeta(key=key, value=value))
                session.commit()
            receipt = {
                "created_at": timestamp(), "dialect": "mysql", "server_version": version,
                "tls_cipher_present": True, "certificate_verification": True,
                "key": key, "expected_value": value,
                "before": {"pid": args.process_id, "generation": args.generation},
                "scope": "Only one synthetic app_meta marker; no account or financial rows changed",
                "restart_verified": False, "published_redeploy_verified": False,
                "cleaned": False,
            }
        else:
            receipt = json.loads(args.receipt.read_text())
            key, value = receipt["key"], receipt["expected_value"]
            assert key.startswith("validation_persistence_") and len(key) == 55
            assert value.startswith("synthetic-only-restart-probe:")
            with factory() as session:
                row = session.get(AppMeta, key)
                assert row is not None and row.value == value, "Synthetic marker missing or changed"
                if args.action == "verify":
                    if args.process_id is not None:
                        assert args.process_id != receipt["before"]["pid"], "Process must actually change"
                    if args.generation is not None:
                        assert args.generation > receipt["before"]["generation"]
                    receipt["read_back_at"] = timestamp()
                    receipt["after"] = {"pid": args.process_id, "generation": args.generation}
                    receipt["restart_verified"] = args.process_id is not None
                else:
                    # Exact synthetic key AND expected value. Never a wildcard or financial DELETE.
                    result = session.execute(delete(AppMeta).where(AppMeta.key == key, AppMeta.value == value))
                    assert result.rowcount == 1
                    session.commit()
                    assert session.get(AppMeta, key) is None
                    receipt["cleaned"] = True
                    receipt["cleanup_at"] = timestamp()
        args.receipt.parent.mkdir(parents=True, exist_ok=True)
        args.receipt.write_text(json.dumps(receipt, indent=2) + "\n")
        print(json.dumps({"action": args.action, "success": True, "restart_verified": receipt["restart_verified"], "cleaned": receipt["cleaned"], "receipt": str(args.receipt)}))
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
