from __future__ import annotations

from typing import Annotated, TypeAlias

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agent.graph import run_agent
from app.database import get_db_from_request
from app.models import AgentRun
from app.schemas import AgentQuery

router = APIRouter(prefix="/api/agent", tags=["agent"])
Db: TypeAlias = Annotated[Session, Depends(get_db_from_request)]


@router.post("/query")
def query_agent(payload: AgentQuery, session: Db):
    result = run_agent(session, payload.query, payload.period)
    session.add(AgentRun(query=payload.query, intent=result["intent"], selected_tools=result["tools"], response_summary=result["answer"][:1000]))
    session.commit()
    return result


@router.get("/history")
def agent_history(session: Db, limit: int = Query(default=12, ge=1, le=50)):
    runs = session.scalars(select(AgentRun).order_by(AgentRun.created_at.desc(), AgentRun.id.desc()).limit(limit)).all()
    return {
        "items": [
            {
                "id": row.id,
                "query": row.query,
                "intent": row.intent,
                "tools": row.selected_tools,
                "response_summary": row.response_summary,
                "created_at": row.created_at.isoformat(),
            }
            for row in runs
        ]
    }
