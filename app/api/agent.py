from __future__ import annotations

from typing import Annotated, TypeAlias

from fastapi import APIRouter, Depends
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
