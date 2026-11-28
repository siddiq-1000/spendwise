from __future__ import annotations

import hashlib
import hmac
import json
import secrets
from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.sync import snapshot
from app.api.transactions import _apply_payload
from app.database import get_db_from_request
from app.models import Account, Budget, RecoverySnapshot, RestorePreview, Transaction
from app.schemas import BudgetInput, TransactionInput, amount_to_paise

router = APIRouter(prefix="/api/data", tags=["backup and recovery"])
Db = Annotated[Session, Depends(get_db_from_request)]
MAX_BACKUP_BYTES = 12 * 1024 * 1024
MAX_RECORDS = 20000


def canonical(value: dict) -> bytes:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def checksum(value: dict) -> str:
    return hashlib.sha256(canonical({key: item for key, item in value.items() if key != "checksum"})).hexdigest()


def export_backup(session: Session) -> dict:
    transactions = []
    for row in session.scalars(select(Transaction).order_by(Transaction.id)):
        transactions.append({"sync_id": row.sync_id, "is_demo": row.is_demo, "category_source": row.category_source, "data": {
            "description": row.description, "amount": f"{row.amount_paise // 100}.{row.amount_paise % 100:02d}",
            "transaction_date": row.transaction_date.isoformat(), "transaction_type": row.transaction_type,
            "category": row.category, "merchant": row.merchant, "notes": row.notes,
        }})
    budgets = [{"sync_id": row.sync_id, "is_demo": row.is_demo, "data": {"period": row.period, "category": row.category, "limit": f"{row.limit_paise // 100}.{row.limit_paise % 100:02d}"}} for row in session.scalars(select(Budget).order_by(Budget.id))]
    value = {"format": "spendwise", "schema_version": 1, "owner_id": session.info["owner_id"], "exported_at": datetime.now(timezone.utc).isoformat(), "transactions": transactions, "budgets": budgets}
    value["checksum"] = checksum(value)
    return value


class TransactionBackup(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sync_id: UUID
    is_demo: bool = Field(strict=True)
    category_source: Literal["user", "suggested", "demo"]
    data: TransactionInput


class BudgetBackup(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sync_id: UUID
    is_demo: bool = Field(strict=True)
    data: BudgetInput


class Backup(BaseModel):
    model_config = ConfigDict(extra="forbid")
    format: Literal["spendwise"]
    schema_version: Literal[1]
    owner_id: str = Field(min_length=1, max_length=64)
    exported_at: datetime
    transactions: list[TransactionBackup] = Field(max_length=MAX_RECORDS)
    budgets: list[BudgetBackup] = Field(max_length=MAX_RECORDS)
    checksum: str = Field(pattern=r"^[a-f0-9]{64}$")


def validate_backup(value: dict, owner: str) -> Backup:
    try:
        if len(canonical(value)) > MAX_BACKUP_BYTES:
            raise ValueError("Backup exceeds the 12 MiB limit")
        parsed = Backup.model_validate(value)
        if parsed.owner_id != owner:
            raise ValueError("This backup belongs to a different account")
        if not hmac.compare_digest(parsed.checksum, checksum(value)):
            raise ValueError("Backup checksum does not match; the file may be incomplete or modified")
        for records in (parsed.transactions, parsed.budgets):
            ids = [str(row.sync_id) for row in records]
            if len(ids) != len(set(ids)):
                raise ValueError("Backup contains duplicate record identifiers")
        keys = [(row.data.period, row.data.category) for row in parsed.budgets]
        if len(keys) != len(set(keys)):
            raise ValueError("Backup contains duplicate monthly category budgets")
        return parsed
    except (ValueError, TypeError, ValidationError) as exc:
        raise HTTPException(422, f"Cannot restore: {str(exc)[:500]}") from exc


class PreviewInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    backup: dict


class ConfirmRestore(BaseModel):
    model_config = ConfigDict(extra="forbid")
    token: str = Field(min_length=32, max_length=64)
    confirm: Literal[True]


@router.get("/export")
def export(session: Db):
    # Plaintext JSON, integrity checksum only; never describe this as encrypted.
    return export_backup(session)


@router.post("/restore/preview")
def preview(payload: PreviewInput, session: Db):
    parsed = validate_backup(payload.backup, session.info["owner_id"])
    account = session.get(Account, session.info["owner_id"])
    assert account is not None
    expires = datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(minutes=10)
    token = secrets.token_urlsafe(32)
    session.add(RestorePreview(token=token, backup=payload.backup, base_version=account.data_version, expires_at=expires))
    session.commit()
    return {"token": token, "transaction_count": len(parsed.transactions), "budget_count": len(parsed.budgets), "current_version": account.data_version, "expires_at": expires.isoformat() + "Z"}


@router.post("/restore/confirm")
def confirm(payload: ConfirmRestore, session: Db):
    preview_row = session.scalar(select(RestorePreview).where(RestorePreview.token == payload.token))
    if preview_row is None or preview_row.used or preview_row.expires_at < datetime.now(timezone.utc).replace(tzinfo=None):
        raise HTTPException(409, "Restore preview expired or was already used. Preview the backup again.")
    account = session.get(Account, session.info["owner_id"])
    assert account is not None
    if account.data_version != preview_row.base_version:
        raise HTTPException(409, "Your data changed since this preview. Preview again before replacing anything.")
    parsed = validate_backup(preview_row.backup, session.info["owner_id"])
    recovery = RecoverySnapshot(backup=export_backup(session))
    session.add(recovery)
    existing_transactions = {row.sync_id: row for row in session.scalars(select(Transaction).execution_options(include_deleted=True))}
    existing_budgets = {row.sync_id: row for row in session.scalars(select(Budget).execution_options(include_deleted=True))}
    by_budget_key = {(row.period, row.category): row for row in existing_budgets.values()}
    incoming_transaction_ids = {str(item.sync_id) for item in parsed.transactions}
    incoming_budget_keys = {(item.data.period, item.data.category) for item in parsed.budgets}
    for row in existing_transactions.values():
        if row.sync_id not in incoming_transaction_ids:
            row.is_deleted = True
    for row in existing_budgets.values():
        if (row.period, row.category) not in incoming_budget_keys:
            row.is_deleted = True
    for item in parsed.transactions:
        sync_id = str(item.sync_id)
        row = existing_transactions.get(sync_id)
        if row is None:
            row = Transaction(sync_id=sync_id)
            session.add(row)
        _apply_payload(row, item.data)
        row.is_deleted, row.is_demo, row.category_source = False, item.is_demo, item.category_source
    for item in parsed.budgets:
        sync_id = str(item.sync_id)
        row = existing_budgets.get(sync_id)
        # Reject a UUID re-used for a different budget identity, rather than transplant it.
        if row is not None and (row.period, row.category) != (item.data.period, item.data.category):
            raise HTTPException(422, "A backup budget identifier conflicts with an existing budget identity.")
        if row is None:
            row = by_budget_key.get((item.data.period, item.data.category))
        if row is None:
            row = Budget(sync_id=sync_id, period=item.data.period, category=item.data.category)
            session.add(row)
        row.limit_paise, row.is_deleted, row.is_demo = amount_to_paise(item.data.limit), False, item.is_demo
    # Force a new revision even for unchanged restored rows, invalidating other devices' stale edits.
    for row in list(existing_transactions.values()) + list(existing_budgets.values()):
        row.revision += 1
    account.data_version += 1
    preview_row.used = True
    session.flush()
    recovery_id = recovery.id
    session.commit()
    return {"snapshot": snapshot(session), "recovery_id": recovery_id}


@router.get("/recovery")
def list_recovery(session: Db):
    rows = session.scalars(select(RecoverySnapshot).order_by(RecoverySnapshot.created_at.desc()))
    return {"items": [{"id": row.id, "created_at": row.created_at.isoformat() + "Z", "transaction_count": len(row.backup["transactions"]), "budget_count": len(row.backup["budgets"])} for row in rows]}


@router.get("/recovery/{recovery_id}")
def download_recovery(recovery_id: str, session: Db):
    row = session.get(RecoverySnapshot, recovery_id)
    if row is None:
        raise HTTPException(404, "Recovery snapshot not found")
    return row.backup
