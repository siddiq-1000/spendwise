from __future__ import annotations

import os
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DATABASE_PATH = PROJECT_ROOT / "data" / "database.sqlite"


def database_url() -> str:
    """Resolve DATABASE_URL or the local SQLite database path."""
    configured = os.getenv("DATABASE_URL", "").strip()
    if configured:
        # Accept the common libpq spelling as a convenience for SQLAlchemy 2.
        if configured.startswith("postgres://"):
            configured = "postgresql+psycopg://" + configured[len("postgres://") :]
        if configured.startswith("mysql://"):
            configured = "mysql+pymysql://" + configured[len("mysql://") :]
        return configured
    return f"sqlite:///{DEFAULT_DATABASE_PATH.as_posix()}"


def project_path(*parts: str) -> Path:
    return PROJECT_ROOT.joinpath(*parts)
