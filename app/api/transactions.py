from __future__ import annotations

from typing import Annotated, TypeAlias

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.database import get_db_from_request, seed_demo_data
from app.models import Budget, Transaction
from app.schemas import ConfirmInput, TransactionInput, amount_to_paise, normalize_category, normalize_period
from app.services.analytics import period_bounds, serialize_transaction
from app.services.categorization import suggest_category
from app.services.csv_import import MAX_BYTES, CsvImportError, import_csv

router = APIRouter(prefix="/api", tags=["transactions"])
Db: TypeAlias = Annotated[Session, Depends(get_db_from_request)]


def _period(value: str) -> str:
    try:
        return normalize_period(value)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


def _transaction_or_404(session: Session, transaction_id: int) -> Transaction:
    transaction = session.get(Transaction, transaction_id)
    if transaction is None:
        raise HTTPException(status_code=404, detail="Transaction not found")
    return transaction


def _apply_payload(transaction: Transaction, payload: TransactionInput) -> Transaction:
    category = payload.category or suggest_category(payload.description)
    transaction.description = payload.description
    transaction.amount_paise = amount_to_paise(payload.amount)
    transaction.transaction_date = payload.transaction_date
    transaction.transaction_type = payload.transaction_type
    transaction.category = category
    transaction.merchant = payload.merchant
    transaction.notes = payload.notes
    transaction.category_source = "user" if payload.category else "suggested"
    # Editing synthetic data changes ownership so a later clear preserves the edited row.
    transaction.is_demo = False
    return transaction


@router.get("/transactions")
def list_transactions(
    session: Db,
    period: str | None = None,
    search: str | None = None,
    category: str | None = None,
    transaction_type: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
):
    query, count_query = select(Transaction), select(func.count(Transaction.id))
    if period:
        selected_period = _period(period)
        start, end = period_bounds(selected_period)
        condition = (Transaction.transaction_date >= start) & (Transaction.transaction_date <= end)
        query, count_query = query.where(condition), count_query.where(condition)
    if search and search.strip():
        term = search.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        pattern = f"%{term}%"
        condition = or_(Transaction.description.ilike(pattern, escape="\\"), Transaction.merchant.ilike(pattern, escape="\\"), Transaction.notes.ilike(pattern, escape="\\"))
        query, count_query = query.where(condition), count_query.where(condition)
    if category and category.strip():
        try:
            selected_category = normalize_category(category)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        query, count_query = query.where(Transaction.category == selected_category), count_query.where(Transaction.category == selected_category)
    if transaction_type and transaction_type.strip():
        normalized_type = transaction_type.strip().casefold()
        if normalized_type not in {"expense", "income"}:
            raise HTTPException(status_code=422, detail="transaction_type must be 'expense' or 'income'")
        query, count_query = query.where(Transaction.transaction_type == normalized_type), count_query.where(Transaction.transaction_type == normalized_type)
    total = int(session.scalar(count_query) or 0)
    rows = session.scalars(query.order_by(Transaction.transaction_date.desc(), Transaction.id.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return {"items": [serialize_transaction(row) for row in rows], "total": total, "page": page, "page_size": page_size}


@router.post("/transactions")
def create_transaction(payload: TransactionInput, session: Db):
    transaction = _apply_payload(Transaction(), payload)
    session.add(transaction)
    session.commit()
    session.refresh(transaction)
    return serialize_transaction(transaction)


@router.put("/transactions/{transaction_id}")
def update_transaction(transaction_id: int, payload: TransactionInput, session: Db):
    transaction = _apply_payload(_transaction_or_404(session, transaction_id), payload)
    session.commit()
    session.refresh(transaction)
    return serialize_transaction(transaction)


@router.delete("/transactions/{transaction_id}")
def delete_transaction(transaction_id: int, session: Db):
    _transaction_or_404(session, transaction_id).is_deleted = True
    session.commit()
    return {"ok": True}


@router.post("/categorize")
def categorize(body: dict, session: Db):
    description = body.get("description") if isinstance(body, dict) else None
    if not isinstance(description, str) or not description.strip() or len(description) > 1000:
        raise HTTPException(status_code=422, detail="description must be a non-empty string of at most 1000 characters")
    return {"category": suggest_category(description), "method": "keyword-rule"}


@router.post("/transactions/import")
async def import_transactions(file: UploadFile = File(...), session: Session = Depends(get_db_from_request)):
    content = await file.read(MAX_BYTES + 1)
    await file.close()
    try:
        return import_csv(session, content)
    except CsvImportError as exc:
        status = 413 if "limit" in str(exc).casefold() else 422
        raise HTTPException(status_code=status, detail=str(exc)) from exc


@router.post("/demo/reset")
def reset_demo(body: ConfirmInput, session: Db):
    for row in session.scalars(select(Transaction).where(Transaction.is_demo.is_(True))):
        row.is_deleted = True
    for row in session.scalars(select(Budget).where(Budget.is_demo.is_(True))):
        row.is_deleted = True
    session.flush()
    seed_demo_data(session)
    session.commit()
    count = int(session.scalar(select(func.count(Transaction.id)).where(Transaction.is_demo.is_(True))) or 0)
    return {"ok": True, "demo_count": count}


@router.delete("/demo")
def clear_demo(body: ConfirmInput, session: Db):
    rows = list(session.scalars(select(Transaction).where(Transaction.is_demo.is_(True))))
    deleted_transactions = len(rows)
    for row in rows:
        row.is_deleted = True
    for row in session.scalars(select(Budget).where(Budget.is_demo.is_(True))):
        row.is_deleted = True
    session.commit()
    return {"ok": True, "deleted": deleted_transactions}
