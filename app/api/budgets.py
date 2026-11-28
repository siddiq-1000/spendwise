from __future__ import annotations

from datetime import date
from typing import Annotated, TypeAlias

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db_from_request
from app.models import Budget
from app.schemas import BudgetInput, amount_to_paise, normalize_period
from app.services.analytics import budget_status

router = APIRouter(prefix="/api/budgets", tags=["budgets"])
Db: TypeAlias = Annotated[Session, Depends(get_db_from_request)]


def _period(value: str | None) -> str:
    selected = value or date.today().strftime("%Y-%m")
    try:
        return normalize_period(selected)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("")
def list_budgets(session: Db, period: str | None = None):
    return {"items": budget_status(session, _period(period))}


@router.post("")
def upsert_budget(payload: BudgetInput, session: Db):
    row = session.scalar(select(Budget).where(Budget.period == payload.period, Budget.category == payload.category).execution_options(include_deleted=True))
    if row is None:
        row = Budget(period=payload.period, category=payload.category, limit_paise=amount_to_paise(payload.limit), is_demo=False)
        session.add(row)
    else:
        row.limit_paise = amount_to_paise(payload.limit)
        row.is_demo = False
        row.is_deleted = False
    session.commit()
    return next(item for item in budget_status(session, payload.period) if item["id"] == row.id)


@router.delete("/{budget_id}")
def delete_budget(budget_id: int, session: Db):
    row = session.get(Budget, budget_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Budget not found")
    row.is_deleted = True
    session.commit()
    return {"ok": True}
