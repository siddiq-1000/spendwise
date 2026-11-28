from __future__ import annotations

import json
import ssl
from datetime import date
from pathlib import Path
from typing import Callable

from fastapi import Depends, HTTPException, Request
from sqlalchemy import Engine, create_engine, event, select, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker, with_loader_criteria
from sqlalchemy.pool import StaticPool

from app.auth import Principal, current_principal
from app.models import Account, AppMeta, Base, Budget, Owned, Transaction, Versioned

CATEGORIES = ["Food", "Transport", "Shopping", "Education", "Housing", "Utilities", "Health", "Entertainment", "Other", "Salary"]


def make_engine(url: str, *, testing: bool = False) -> Engine:
    kwargs: dict = {"future": True, "pool_pre_ping": True}
    if url.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False}
        if testing and (url in ("sqlite://", "sqlite:///:memory:")):
            kwargs["poolclass"] = StaticPool
        else:
            database_file = make_url(url).database
            if database_file and database_file != ":memory:":
                Path(database_file).expanduser().resolve().parent.mkdir(parents=True, exist_ok=True)
        engine = create_engine(url, **kwargs)
        from sqlalchemy import event

        @event.listens_for(engine, "connect")
        def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

        return engine
    kwargs.update(pool_recycle=240, pool_timeout=15)
    connection_url = make_url(url)
    if connection_url.drivername == "mysql+pymysql" and "ssl" in connection_url.query:
        # Managed DSNs encode mysql2 TLS options as JSON; PyMySQL needs an SSLContext.
        # Never remove TLS or silently accept an unverified connection.
        try:
            tls_value = connection_url.query["ssl"]
            if not isinstance(tls_value, str):
                raise ValueError("Repeated MySQL TLS options are unsupported.")
            tls_options = json.loads(tls_value)
        except (TypeError, ValueError) as exc:
            raise ValueError("The MySQL TLS option must be a verified JSON object.") from exc
        if (not isinstance(tls_options, dict)
                or set(tls_options) - {"rejectUnauthorized"}
                or tls_options.get("rejectUnauthorized", True) is not True):
            raise ValueError("Unsupported MySQL TLS options; certificate verification is required.")
        kwargs["connect_args"] = {"ssl": ssl.create_default_context()}
        return create_engine(connection_url.difference_update_query(["ssl"]), **kwargs)
    return create_engine(url, **kwargs)


def make_session_factory(engine: Engine) -> sessionmaker[Session]:
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False, class_=Session)


def month_shift(period: str, offset: int) -> str:
    year, month = map(int, period.split("-"))
    absolute = year * 12 + month - 1 + offset
    return f"{absolute // 12:04d}-{absolute % 12 + 1:02d}"


def seed_demo_data(session: Session, today: date | None = None) -> None:
    """Insert a deterministic, explicitly synthetic seven-month demonstration."""
    today = today or date.today()
    current = today.strftime("%Y-%m")
    expense_rows = [
        ("Groceries and produce", "Food", 3850, 3, "Fresh Basket"),
        ("Metro card recharge", "Transport", 1200, 5, "City Metro"),
        ("Course materials", "Education", 2450, 8, "Campus Books"),
        ("Electricity bill", "Utilities", 1780, 11, "Power Utility"),
        ("Lunch with colleagues", "Food", 940, 14, "Corner Kitchen"),
        ("Pharmacy essentials", "Health", 680, 17, "Care Pharmacy"),
        ("Household supplies", "Shopping", 2190, 20, "Daily Needs"),
        ("Internet plan", "Utilities", 999, 23, "NetConnect"),
        ("Weekend film", "Entertainment", 750, 26, "City Cinema"),
        ("Monthly rent", "Housing", 12500, 1, "Greenview Homes"),
    ]
    variation = [0, 180, -90, 260, 120, -140, 310]
    for index, offset in enumerate(range(-6, 1)):
        period = month_shift(current, offset)
        year, month = map(int, period.split("-"))
        for row_index, (description, category, base_rupees, day, merchant) in enumerate(expense_rows):
            txn_date = date(year, month, min(day, 28))
            if txn_date > today:
                continue
            adjust = variation[(index + row_index) % len(variation)]
            session.add(Transaction(
                description=description,
                amount_paise=max(100, (base_rupees + adjust) * 100),
                transaction_type="expense",
                category=category,
                transaction_date=txn_date,
                merchant=merchant,
                notes="Synthetic demonstration record; not a real purchase.",
                category_source="demo",
                is_demo=True,
            ))
        session.add(Transaction(
            description="Monthly salary (demo)",
            amount_paise=6_500_000,
            transaction_type="income",
            category="Salary",
            transaction_date=date(year, month, 1),
            merchant="Example Employer",
            notes="Synthetic demonstration income; not a real deposit.",
            category_source="demo",
            is_demo=True,
        ))
    for offset in (-1, 0):
        period = month_shift(current, offset)
        for category, limit_rupees in [("Overall", 36000), ("Food", 7500), ("Transport", 4000), ("Shopping", 5000)]:
            existing = session.scalar(select(Budget).where(Budget.period == period, Budget.category == category).execution_options(include_deleted=True))
            if existing is None:
                session.add(Budget(period=period, category=category, limit_paise=limit_rupees * 100, is_demo=True))
            elif existing.is_deleted and existing.is_demo:
                existing.is_deleted = False
                existing.limit_paise = limit_rupees * 100
                existing.is_demo = True
    session.flush()


def initialize_database(engine: Engine, session_factory: sessionmaker[Session], *, seed_on_first_creation: bool = True) -> None:
    """Add private tables only. Legacy transactions/budgets remain unclaimed and unchanged.

    Demo creation is now explicit and account-scoped, never a global startup side effect.
    ``seed_on_first_creation`` is retained for call compatibility, not auto-seeding.
    """
    Base.metadata.create_all(engine)
    with session_factory() as session:
        marker = session.get(AppMeta, "account_schema_v1")
        if marker is None:
            session.add(AppMeta(key="account_schema_v1", value="legacy-preserved-unclaimed"))
            session.commit()


@event.listens_for(Session, "do_orm_execute")
def _scope_account_queries(execute_state):
    owner = execute_state.session.info.get("owner_id")
    if owner is None:
        return  # Internal migration/administration sessions; never exposed by an API.
    execute_state.statement = execute_state.statement.options(
        with_loader_criteria(Owned, lambda row: row.owner_id == owner, include_aliases=True)
    )
    if not execute_state.execution_options.get("include_deleted"):
        execute_state.statement = execute_state.statement.options(
            with_loader_criteria(Versioned, lambda row: row.is_deleted.is_(False), include_aliases=True)
        )


@event.listens_for(Session, "before_flush")
def _stamp_account_changes(session, _flush_context, _instances):
    owner = session.info.get("owner_id")
    changed = False
    for row in list(session.new) + list(session.dirty) + list(session.deleted):
        if isinstance(row, Owned):
            if owner is None:
                raise ValueError("Account-owned writes require an explicit account scope")
            if row in session.new and not row.owner_id:
                row.owner_id = owner
            if row.owner_id != owner:
                raise ValueError("Cross-account write rejected")
        if isinstance(row, Versioned) and row in session.deleted:
            raise ValueError("Financial records must be tombstoned, not hard-deleted")
        if isinstance(row, Versioned) and (row in session.new or session.is_modified(row, include_collections=False)):
            if row not in session.new:
                row.revision += 1
            changed = True
    if changed:
        account = session.get(Account, owner)
        if account is None:
            raise ValueError("Account must exist before financial writes")
        account.data_version += 1


def get_db_from_request(request: Request, principal: Principal = Depends(current_principal)):
    expected_owner = request.headers.get("x-spendwise-owner")
    if expected_owner is not None and expected_owner != principal.id:
        raise HTTPException(401, "The signed-in account changed. Reopen the workspace before syncing or editing.")
    if request.method not in {"GET", "HEAD", "OPTIONS"} and not expected_owner:
        raise HTTPException(403, "The request must be bound to the active account.")
    factory: Callable[[], Session] = request.app.state.session_factory
    with factory() as session:
        session.info["owner_id"] = principal.id
        # Serialize account writes so revision checks and idempotency receipts are atomic.
        writing = request.method not in {"GET", "HEAD", "OPTIONS"}
        if session.get_bind().dialect.name == "sqlite":
            session.execute(text("BEGIN IMMEDIATE" if writing else "BEGIN"))
        if writing:
            session.scalar(select(Account).where(Account.id == principal.id).with_for_update())
        yield session
