from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.api.transactions import _apply_payload
from app.database import get_db_from_request
from app.models import Account, Budget, SyncReceipt, Transaction
from app.schemas import BudgetInput, TransactionInput, amount_to_paise
from app.services.analytics import serialize_transaction
from app.services.money import rupees

router = APIRouter(prefix="/api/sync", tags=["sync"])
Db = Annotated[Session, Depends(get_db_from_request)]


def serialize_budget(row: Budget) -> dict:
    return {"id": row.id, "sync_id": row.sync_id, "revision": row.revision, "is_deleted": row.is_deleted, "period": row.period, "category": row.category, "limit": rupees(row.limit_paise), "limit_paise": row.limit_paise, "is_demo": row.is_demo}


def serialize_record(row: Transaction | Budget) -> dict:
    return serialize_transaction(row) if isinstance(row, Transaction) else serialize_budget(row)


def snapshot(session: Session) -> dict:
    session.flush()
    if session.get_bind().dialect.name == "sqlite" and not session.in_transaction():
        session.execute(text("BEGIN"))
    owner = session.info["owner_id"]
    account = session.get(Account, owner)
    assert account is not None
    session.refresh(account)
    return {
        "owner_id": owner,
        "version": account.data_version,
        "transactions": [serialize_transaction(row) for row in session.scalars(select(Transaction).order_by(Transaction.id).execution_options(include_deleted=True))],
        "budgets": [serialize_budget(row) for row in session.scalars(select(Budget).order_by(Budget.id).execution_options(include_deleted=True))],
        "synced_at": datetime.now(timezone.utc).isoformat(),
    }


class Operation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    op_id: UUID
    entity: Literal["transaction", "budget"]
    sync_id: UUID
    action: Literal["upsert", "delete"]
    base_revision: int = Field(ge=0, strict=True)
    data: dict = Field(default_factory=dict)


class Push(BaseModel):
    model_config = ConfigDict(extra="forbid")
    operations: list[Operation] = Field(min_length=1, max_length=100)


@router.get("")
def pull(session: Db):
    return snapshot(session)


@router.post("")
def push(payload: Push, session: Db):
    # Validate the entire batch before persistence; a bad row cannot partially apply.
    validated = []
    for operation in payload.operations:
        try:
            parsed = None
            if operation.action == "upsert":
                schema = TransactionInput if operation.entity == "transaction" else BudgetInput
                parsed = schema.model_validate(operation.data)
            validated.append((operation, parsed))
        except (ValueError, ValidationError) as exc:
            raise HTTPException(422, f"Invalid {operation.entity} data: {str(exc)[:400]}") from exc
    results = []
    for operation, parsed in validated:
        op_id, sync_id = str(operation.op_id), str(operation.sync_id)
        digest = hashlib.sha256(json.dumps(operation.model_dump(mode="json"), sort_keys=True, separators=(",", ":")).encode()).hexdigest()
        receipt = session.scalar(select(SyncReceipt).where(SyncReceipt.op_id == op_id))
        if receipt is not None:
            if receipt.request_hash != digest:
                raise HTTPException(409, "An operation ID was reused with different content. Keep the original retry or create a new operation ID.")
            results.append(receipt.result)
            continue
        model = Transaction if operation.entity == "transaction" else Budget
        row = session.scalar(select(model).where(model.sync_id == sync_id).execution_options(include_deleted=True))
        conflict = (row is None and operation.base_revision != 0) or (row is not None and row.revision != operation.base_revision)
        # A distinct UUID must not bypass the natural key of an existing budget.
        if row is None and isinstance(parsed, BudgetInput):
            existing = session.scalar(select(Budget).where(Budget.period == parsed.period, Budget.category == parsed.category).execution_options(include_deleted=True))
            if existing is not None:
                conflict, row = True, existing
        if row is None and operation.action == "delete":
            conflict = True
        if isinstance(row, Budget) and isinstance(parsed, BudgetInput) and (row.period != parsed.period or row.category != parsed.category):
            conflict = True  # Identity changes must be explicit delete + create, not duplicate upserts.
        if conflict:
            result = {"op_id": op_id, "status": "conflict", "record": serialize_record(row) if row else None}
        else:
            if row is None:
                row = model(sync_id=sync_id)
                session.add(row)
            if operation.action == "delete":
                row.is_deleted = True
            elif isinstance(row, Transaction) and isinstance(parsed, TransactionInput):
                _apply_payload(row, parsed)
                row.is_deleted = False
            elif isinstance(row, Budget) and isinstance(parsed, BudgetInput):
                row.period, row.category = parsed.period, parsed.category
                row.limit_paise, row.is_demo, row.is_deleted = amount_to_paise(parsed.limit), False, False
            session.flush()
            result = {"op_id": op_id, "status": "applied", "record": serialize_record(row)}
        session.add(SyncReceipt(op_id=op_id, request_hash=digest, result=result))
        session.flush()  # Later operations in the same batch see both revision and receipt.
        results.append(result)
    session.commit()
    return {"results": results, "snapshot": snapshot(session)}
