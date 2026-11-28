#!/usr/bin/env python3
"""Finite synthetic backend for tools/verify_pwa.cjs.

This test fixture must always receive an explicit SQLite file path. It never
uses the application's configured/default DATABASE_URL and binds only to
127.0.0.1. Browser tests stub only GET /api/auth/me; all financial and sync
routes run through the real FastAPI app and this disposable database.
"""
from __future__ import annotations

import argparse
import os
import sys
from contextlib import asynccontextmanager
from hashlib import sha256
from pathlib import Path


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--db-path", required=True, help="Temporary SQLite file created by the parent test harness")
    parser.add_argument("--port", required=True, type=int)
    parser.add_argument("--no-demo", action="store_true", help="Start the synthetic account empty for sample-loader tests")
    args = parser.parse_args()

    database_file = Path(args.db_path).expanduser().resolve()
    if not database_file.parent.exists():
        raise SystemExit("The explicit temporary database directory must already exist")
    db_url = f"sqlite:///{database_file}"

    # The project module constructs an unused module-level app during import.
    # Point even that object at the same explicitly temporary SQLite file;
    # create_app below also receives db_url directly.
    os.environ["DATABASE_URL"] = db_url
    os.environ["MANUS_PROJECT_ID"] = "spendwise-pwa-test-project"
    os.environ["MANUS_OAUTH_PORTAL_URL"] = "https://identity.invalid"
    os.environ["MANUS_OAUTH_API_URL"] = "https://identity.invalid"
    os.environ["MANUS_JWT_SECRET"] = "test-only-pwa-fixture-secret-never-use-in-production"

    project_root = Path(__file__).resolve().parents[1]
    sys.path.insert(0, str(project_root))

    from app.database import seed_demo_data  # noqa: E402
    from app.main import create_app  # noqa: E402
    from app.models import Account  # noqa: E402
    import uvicorn  # noqa: E402

    owner_id = sha256(b"spendwise-pwa-test-project:synthetic-mockup").hexdigest()
    app = create_app(db_url=db_url)
    original_lifespan = app.router.lifespan_context

    @asynccontextmanager
    async def test_lifespan(application):
        async with original_lifespan(application):
            with application.state.session_factory() as session:
                session.info["owner_id"] = owner_id
                if session.get(Account, owner_id) is None:
                    session.add(Account(id=owner_id, name="Synthetic PWA test workspace"))
                    session.flush()
                if not args.no_demo:
                    seed_demo_data(session)
                session.commit()
            yield

    app.router.lifespan_context = test_lifespan
    uvicorn.run(app, host="127.0.0.1", port=args.port, log_level="warning", access_log=False)


if __name__ == "__main__":
    main()
