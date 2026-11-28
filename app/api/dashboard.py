from __future__ import annotations

from datetime import date
from typing import Annotated, TypeAlias

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import CATEGORIES, get_db_from_request
from app.models import Transaction
from app.schemas import normalize_period
from app.services.analytics import dashboard

router = APIRouter(prefix="/api", tags=["overview"])
Db: TypeAlias = Annotated[Session, Depends(get_db_from_request)]


def _period(value: str | None) -> str:
    selected = value or date.today().strftime("%Y-%m")
    try:
        return normalize_period(selected)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/health")
def health(request: Request):
    with request.app.state.session_factory() as session:
        session.execute(select(1))
    return {"status": "ok", "agent": "deterministic-tool-agent", "database": request.app.state.engine.dialect.name}


@router.get("/meta")
def metadata(session: Db):
    total = int(session.scalar(select(func.count(Transaction.id))) or 0)
    demos = int(session.scalar(select(func.count(Transaction.id)).where(Transaction.is_demo.is_(True))) or 0)
    today = date.today()
    return {"categories": CATEGORIES, "today": today.isoformat(), "period": today.strftime("%Y-%m"), "demo_count": demos, "total_count": total}


@router.get("/dashboard")
def get_dashboard(session: Db, period: str | None = None):
    return dashboard(session, _period(period))
