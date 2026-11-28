from __future__ import annotations

import re
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

CATEGORIES = {"Food", "Transport", "Shopping", "Education", "Housing", "Utilities", "Health", "Entertainment", "Other", "Salary"}
PERIOD_RE = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")


def normalize_period(value: str) -> str:
    if not isinstance(value, str) or not PERIOD_RE.fullmatch(value):
        raise ValueError("Period must use YYYY-MM format with a valid month")
    year, month = map(int, value.split("-"))
    if year < 1900 or year > 9999:
        raise ValueError("Period year must be between 1900 and 9999")
    return f"{year:04d}-{month:02d}"


def normalize_category(value: str, *, allow_overall: bool = False) -> str:
    cleaned = value.strip()
    if allow_overall and cleaned.casefold() == "overall":
        return "Overall"
    for category in CATEGORIES:
        if cleaned.casefold() == category.casefold():
            return category
    raise ValueError("Choose a supported category")


def amount_to_paise(value: Decimal | int | float | str) -> int:
    try:
        amount = Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError):
        raise ValueError("Amount must be a valid rupee value")
    if not amount.is_finite() or amount <= 0:
        raise ValueError("Amount must be greater than zero")
    if int(amount.as_tuple().exponent) < -2:
        raise ValueError("Amount can have at most two decimal places")
    paise = amount * 100
    if paise != paise.to_integral_value():
        raise ValueError("Amount can have at most two decimal places")
    if paise > 99_999_999_999:
        raise ValueError("Amount is too large")
    return int(paise)


class TransactionInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    description: str = Field(min_length=1, max_length=240)
    amount: Decimal
    transaction_date: date
    category: str = ""
    transaction_type: Literal["expense", "income"]
    merchant: str = Field(default="", max_length=160)
    notes: str = Field(default="", max_length=2000)

    @field_validator("description")
    @classmethod
    def nonblank_description(cls, value: str) -> str:
        if not value:
            raise ValueError("Description is required")
        return value

    @field_validator("amount")
    @classmethod
    def valid_amount(cls, value: Decimal) -> Decimal:
        amount_to_paise(value)
        return value

    @field_validator("transaction_date", mode="before")
    @classmethod
    def strict_date(cls, value):
        if isinstance(value, datetime):
            raise ValueError("Transaction date must be a calendar date")
        if isinstance(value, date):
            return value
        if not isinstance(value, str):
            raise ValueError("Transaction date must use YYYY-MM-DD format")
        try:
            parsed = date.fromisoformat(value)
        except ValueError:
            raise ValueError("Transaction date must use YYYY-MM-DD format")
        if parsed.isoformat() != value:
            raise ValueError("Transaction date must use YYYY-MM-DD format")
        return parsed

    @field_validator("transaction_date")
    @classmethod
    def not_future(cls, value: date) -> date:
        if value.year < 1900:
            raise ValueError("Transaction date must be on or after 1900-01-01")
        if value > date.today():
            raise ValueError("Transaction date cannot be in the future")
        return value

    @field_validator("category")
    @classmethod
    def category_or_auto(cls, value: str) -> str:
        if not value:
            return ""
        return normalize_category(value)


class BudgetInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    period: str
    category: str
    limit: Decimal

    @field_validator("period")
    @classmethod
    def valid_period(cls, value: str) -> str:
        return normalize_period(value)

    @field_validator("category")
    @classmethod
    def valid_category(cls, value: str) -> str:
        return normalize_category(value, allow_overall=True)

    @field_validator("limit")
    @classmethod
    def valid_limit(cls, value: Decimal) -> Decimal:
        amount_to_paise(value)
        return value


class PeriodQuery(BaseModel):
    period: str

    @field_validator("period")
    @classmethod
    def valid_period(cls, value: str) -> str:
        return normalize_period(value)


class AgentQuery(BaseModel):
    query: str = Field(min_length=1, max_length=1000)
    period: str

    @field_validator("query")
    @classmethod
    def nonblank_query(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Query is required")
        return value

    @field_validator("period")
    @classmethod
    def valid_period(cls, value: str) -> str:
        return normalize_period(value)


class ConfirmInput(BaseModel):
    confirm: Literal[True]
