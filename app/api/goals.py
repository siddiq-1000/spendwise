from __future__ import annotations

from typing import Annotated, Literal, TypeAlias

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db_from_request
from app.models import SavingsGoal, SavingsPriority
from app.schemas import amount_to_paise, normalize_period
from app.services.money import rupees as paise_to_rupees

router = APIRouter(prefix="/api/goals", tags=["goals"])
Db: TypeAlias = Annotated[Session, Depends(get_db_from_request)]


class GoalCreateInput(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    target: float = Field(gt=0)
    saved: float = Field(default=0, ge=0)
    target_period: str = ""
    priority_bucket: Literal["myself", "friends", "shared"] = "myself"

    @model_validator(mode="after")
    def validate_period(self) -> "GoalCreateInput":
        clean = self.target_period.strip()
        self.target_period = normalize_period(clean) if clean else ""
        self.title = self.title.strip()
        return self


class GoalUpdateInput(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=160)
    target: float | None = Field(default=None, gt=0)
    saved: float | None = Field(default=None, ge=0)
    target_period: str | None = None
    priority_bucket: Literal["myself", "friends", "shared"] | None = None


class PriorityUpdateInput(BaseModel):
    monthly_target: float = Field(default=0, ge=0)
    myself_percent: int = Field(ge=0, le=100)
    friends_percent: int = Field(ge=0, le=100)

    @model_validator(mode="after")
    def check_total(self) -> "PriorityUpdateInput":
        if self.myself_percent + self.friends_percent != 100:
            raise ValueError("Myself and Friends percentages must add up to 100%.")
        return self


def _serialize_goal(row: SavingsGoal) -> dict:
    target = paise_to_rupees(row.target_paise)
    saved = paise_to_rupees(row.saved_paise)
    remaining_paise = max(0, row.target_paise - row.saved_paise)
    percent = round(min(100.0, (row.saved_paise / row.target_paise) * 100), 1) if row.target_paise > 0 else 0.0
    return {
        "id": row.id,
        "title": row.title,
        "target": target,
        "saved": saved,
        "remaining": paise_to_rupees(remaining_paise),
        "percent": percent,
        "target_period": row.target_period,
        "priority_bucket": row.priority_bucket,
    }


def _serialize_priority(row: SavingsPriority | None) -> dict:
    if row is None:
        return {"monthly_target": 0.0, "myself_percent": 70, "friends_percent": 30}
    return {
        "monthly_target": paise_to_rupees(row.monthly_target_paise),
        "myself_percent": row.myself_percent,
        "friends_percent": row.friends_percent,
    }


@router.get("")
def list_goals(session: Db):
    goals = session.scalars(select(SavingsGoal).order_by(SavingsGoal.id.desc())).all()
    priority = session.scalar(select(SavingsPriority))
    return {
        "goals": [_serialize_goal(row) for row in goals],
        "priority": _serialize_priority(priority),
    }


@router.post("")
def create_goal(payload: GoalCreateInput, session: Db):
    saved_paise = round(payload.saved * 100)
    row = SavingsGoal(
        title=payload.title,
        target_paise=amount_to_paise(payload.target),
        saved_paise=saved_paise,
        target_period=payload.target_period,
        priority_bucket=payload.priority_bucket,
    )
    session.add(row)
    session.commit()
    session.refresh(row)
    return _serialize_goal(row)


@router.patch("/{goal_id}")
def update_goal(goal_id: int, payload: GoalUpdateInput, session: Db):
    row = session.scalar(select(SavingsGoal).where(SavingsGoal.id == goal_id))
    if row is None:
        raise HTTPException(status_code=404, detail="Goal not found.")
    if payload.title is not None:
        row.title = payload.title.strip()
    if payload.target is not None:
        row.target_paise = amount_to_paise(payload.target)
    if payload.saved is not None:
        row.saved_paise = round(payload.saved * 100)
    if payload.target_period is not None:
        clean = payload.target_period.strip()
        row.target_period = normalize_period(clean) if clean else ""
    if payload.priority_bucket is not None:
        row.priority_bucket = payload.priority_bucket
    session.commit()
    session.refresh(row)
    return _serialize_goal(row)


@router.delete("/{goal_id}")
def delete_goal(goal_id: int, session: Db):
    row = session.scalar(select(SavingsGoal).where(SavingsGoal.id == goal_id))
    if row is None:
        raise HTTPException(status_code=404, detail="Goal not found.")
    session.delete(row)
    session.commit()
    return {"ok": True}


@router.put("/priority")
def update_priority(payload: PriorityUpdateInput, session: Db):
    row = session.scalar(select(SavingsPriority))
    target_paise = round(payload.monthly_target * 100)
    if row is None:
        owner_id = session.info.get("owner_id", "")
        row = SavingsPriority(
            owner_id=owner_id,
            monthly_target_paise=target_paise,
            myself_percent=payload.myself_percent,
            friends_percent=payload.friends_percent,
        )
        session.add(row)
    else:
        row.monthly_target_paise = target_paise
        row.myself_percent = payload.myself_percent
        row.friends_percent = payload.friends_percent
    session.commit()
    session.refresh(row)
    return _serialize_priority(row)
