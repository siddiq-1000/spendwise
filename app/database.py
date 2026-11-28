from __future__ import annotations

from datetime import date
from pathlib import Path
from typing import Callable

from fastapi import Request
from sqlalchemy import Engine, create_engine, inspect, select
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.models import AppMeta, Base, Budget, Transaction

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
            existing = session.scalar(select(Budget).where(Budget.period == period, Budget.category == category))
            if existing is None:
                session.add(Budget(period=period, category=category, limit_paise=limit_rupees * 100, is_demo=True))
    session.flush()


def initialize_database(engine: Engine, session_factory: sessionmaker[Session], *, seed_on_first_creation: bool = True) -> None:
    """Create schema and persist a one-time seed marker, including when seeding is disabled."""
    if engine.dialect.name == "sqlite":
        database_file = engine.url.database
        database_existed = bool(database_file and database_file != ":memory:" and Path(database_file).expanduser().exists())
    else:
        database_existed = bool(inspect(engine).get_table_names())
    Base.metadata.create_all(engine)
    with session_factory() as session:
        marker = session.get(AppMeta, "demo_seed_initialized")
        if marker is None:
            if seed_on_first_creation and not database_existed:
                seed_demo_data(session)
            session.add(AppMeta(key="demo_seed_initialized", value="true"))
            session.commit()


def get_db_from_request(request: Request):
    factory: Callable[[], Session] = request.app.state.session_factory
    with factory() as session:
        yield session
