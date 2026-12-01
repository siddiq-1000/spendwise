from __future__ import annotations

from datetime import date, datetime
from uuid import uuid4

from sqlalchemy import BigInteger, Boolean, CheckConstraint, Date, DateTime, Integer, JSON, String, Text, UniqueConstraint, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class Account(Base):
    __tablename__ = "accounts"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False, default="Your account")
    data_version: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.current_timestamp())


class Owned:
    owner_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)


class OAuthNonce(Base):
    __tablename__ = "oauth_nonces"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    used: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class Versioned(Owned):
    sync_id: Mapped[str] = mapped_column(String(36), nullable=False, default=lambda: str(uuid4()))
    revision: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    is_deleted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class Transaction(Versioned, Base):
    # New names deliberately isolate unowned legacy records. Never auto-claim them.
    __tablename__ = "account_transactions"
    __table_args__ = (
        UniqueConstraint("owner_id", "sync_id", name="uq_transaction_owner_sync"),
        CheckConstraint("amount_paise > 0", name="ck_account_amount_positive"),
        CheckConstraint("transaction_type IN ('expense', 'income')", name="ck_account_transaction_type"),
        CheckConstraint("category_source IN ('user', 'suggested', 'demo')", name="ck_account_category_source"),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    description: Mapped[str] = mapped_column(String(240), nullable=False)
    amount_paise: Mapped[int] = mapped_column(BigInteger, nullable=False)
    transaction_type: Mapped[str] = mapped_column(String(10), nullable=False)
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    transaction_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    merchant: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    category_source: Mapped[str] = mapped_column(String(12), nullable=False, default="user")
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.current_timestamp())
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.current_timestamp(), onupdate=func.current_timestamp())


class Budget(Versioned, Base):
    __tablename__ = "account_budgets"
    __table_args__ = (
        UniqueConstraint("owner_id", "period", "category", name="uq_account_budget_period_category"),
        UniqueConstraint("owner_id", "sync_id", name="uq_budget_owner_sync"),
        CheckConstraint("limit_paise > 0", name="ck_account_budget_limit_positive"),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    period: Mapped[str] = mapped_column(String(7), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    limit_paise: Mapped[int] = mapped_column(BigInteger, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.current_timestamp())
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.current_timestamp(), onupdate=func.current_timestamp())


class AgentRun(Owned, Base):
    __tablename__ = "account_agent_runs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    query: Mapped[str] = mapped_column(Text, nullable=False)
    intent: Mapped[str] = mapped_column(String(64), nullable=False)
    selected_tools: Mapped[list[str]] = mapped_column(JSON, nullable=False)
    response_summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.current_timestamp())


class SyncReceipt(Owned, Base):
    __tablename__ = "account_sync_receipts"
    __table_args__ = (UniqueConstraint("owner_id", "op_id", name="uq_sync_owner_operation"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    op_id: Mapped[str] = mapped_column(String(36), nullable=False)
    request_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    result: Mapped[dict] = mapped_column(JSON, nullable=False)


class RestorePreview(Owned, Base):
    __tablename__ = "account_restore_previews"
    token: Mapped[str] = mapped_column(String(64), primary_key=True)
    backup: Mapped[dict] = mapped_column(JSON, nullable=False)
    base_version: Mapped[int] = mapped_column(Integer, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    used: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class RecoverySnapshot(Owned, Base):
    __tablename__ = "account_recovery_snapshots"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    backup: Mapped[dict] = mapped_column(JSON, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.current_timestamp())


class AppMeta(Base):
    __tablename__ = "app_meta"
    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    value: Mapped[str] = mapped_column(String(240), nullable=False)


class SavingsGoal(Owned, Base):
    __tablename__ = "account_savings_goals"
    __table_args__ = (
        CheckConstraint("target_paise > 0", name="ck_goal_target_positive"),
        CheckConstraint("saved_paise >= 0", name="ck_goal_saved_nonnegative"),
        CheckConstraint("priority_bucket IN ('myself', 'friends', 'shared')", name="ck_goal_bucket"),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    target_paise: Mapped[int] = mapped_column(BigInteger, nullable=False)
    saved_paise: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    target_period: Mapped[str] = mapped_column(String(7), nullable=False, default="")
    priority_bucket: Mapped[str] = mapped_column(String(16), nullable=False, default="myself")
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.current_timestamp())


class SavingsPriority(Owned, Base):
    __tablename__ = "account_savings_priorities"
    __table_args__ = (
        CheckConstraint("monthly_target_paise >= 0", name="ck_priority_target_nonnegative"),
        CheckConstraint("myself_percent >= 0 AND myself_percent <= 100", name="ck_priority_myself_pct"),
        CheckConstraint("friends_percent >= 0 AND friends_percent <= 100", name="ck_priority_friends_pct"),
    )
    owner_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    monthly_target_paise: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    myself_percent: Mapped[int] = mapped_column(Integer, nullable=False, default=70)
    friends_percent: Mapped[int] = mapped_column(Integer, nullable=False, default=30)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.current_timestamp(), onupdate=func.current_timestamp())
