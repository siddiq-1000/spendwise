from __future__ import annotations

from datetime import date
from typing import Annotated, TypeAlias

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db_from_request
from app.schemas import normalize_period
from app.services.analytics import anomalies, forecast

router = APIRouter(prefix="/api/analysis", tags=["analysis"])
Db: TypeAlias = Annotated[Session, Depends(get_db_from_request)]


def _period(value: str | None) -> str:
    selected = value or date.today().strftime("%Y-%m")
    try:
        return normalize_period(selected)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/anomalies")
def get_anomalies(session: Db, period: str | None = None):
    return anomalies(session, _period(period))


@router.get("/forecast")
def get_forecast(session: Db, period: str | None = None):
    selected = _period(period)
    try:
        return forecast(session, selected)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
