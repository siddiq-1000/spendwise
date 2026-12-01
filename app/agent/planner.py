from __future__ import annotations

import re

from app.agent.state import AgentState, ToolCall
from app.agent.understand import MONTHS, shift_period
from app.schemas import normalize_period


def _explicit_comparison_periods(query: str, default_year: int) -> tuple[str, str] | None:
    month_pattern = "|".join(sorted(MONTHS, key=len, reverse=True))
    pattern = rf"\b(?:(\d{{4}})-(\d{{1,2}})|(\d{{4}})\s+({month_pattern})|({month_pattern})\.?\s*(\d{{4}})?)\b"
    matches = list(re.finditer(pattern, query.casefold()))
    if len(matches) > 2:
        raise ValueError("I can compare two calendar months at a time. Which two months should I use?")
    if len(matches) < 2:
        return None
    periods = []
    months = []
    for match in matches:
        if match.group(1):
            year, month = int(match.group(1)), int(match.group(2))
        else:
            year_text = match.group(3) or match.group(6)
            year = int(year_text) if year_text else None
            month = MONTHS[match.group(4) or match.group(5)]
        months.append(month)
        periods.append([year, month])
    if set(months) == {1, 12} and any(period[0] is None for period in periods):
        raise ValueError("Please name both years for a December/January comparison so I don't assume the wrong year boundary.")
    supplied_year = next((period[0] for period in periods if period[0] is not None), default_year)
    pair = tuple(normalize_period(f"{year if year is not None else supplied_year:04d}-{month:02d}") for year, month in periods)
    if re.search(r"\bfrom\b.*\bto\b", query.casefold()):
        pair = (pair[1], pair[0])
    return pair  # type: ignore[return-value]


def plan(state: AgentState) -> AgentState:
    period = state.resolved_period
    if state.clarification or not period:
        return state
    text = state.query.casefold()
    if state.intent == "monthly_summary":
        state.tool_calls = [ToolCall("calculate_monthly_summary", {"period": period, "category": state.category})]
    elif state.intent == "category_spending":
        state.tool_calls = [ToolCall("analyze_category_spending", {"period": period})]
    elif state.intent == "month_comparison":
        try:
            explicit_pair = _explicit_comparison_periods(text, int(state.requested_period[:4]))
            if explicit_pair:
                current_period, previous_period = explicit_pair
            else:
                current_period = state.requested_period if re.search(r"\b(last|previous|prior)\s+month\b", text) else period
                previous_period = normalize_period(shift_period(current_period, -1))
        except ValueError as exc:
            state.clarification = str(exc)
            return state
        state.tool_calls = [ToolCall("compare_months", {"current_period": current_period, "previous_period": previous_period, "category": state.category})]
    elif state.intent == "budget_status":
        state.tool_calls = [ToolCall("check_budget_status", {"period": period, "category": state.category})]
    elif state.intent == "anomalies":
        state.tool_calls = [ToolCall("detect_unusual_transactions", {"period": period})]
    elif state.intent == "forecast":
        has_explicit_month = bool(re.search(r"\b\d{4}-\d{1,2}\b|\b(?:" + "|".join(sorted(MONTHS, key=len, reverse=True)) + r")\b", text))
        try:
            if has_explicit_month or re.search(r"\b(?:this|current|present|last|previous|prior)\s+month\b", text):
                reference = shift_period(period, -1)
            else:
                reference = state.requested_period
            shift_period(reference, 1)
        except ValueError:
            state.clarification = "I can't forecast beyond December 9999. Please choose a supported reference month with a following calendar month."
            return state
        state.tool_calls = [ToolCall("forecast_monthly_spending", {"reference_period": reference})]
    elif state.intent == "saving_suggestions":
        state.tool_calls = [ToolCall("generate_saving_recommendations", {"period": period})]
    elif state.intent == "savings_forecast":
        state.tool_calls = [ToolCall("predict_next_month_savings", {"reference_period": state.requested_period})]
    elif state.intent == "savings_goals":
        state.tool_calls = [ToolCall("analyze_savings_goals", {"period": period})]
    elif state.intent == "savings_priority_plan":
        state.tool_calls = [ToolCall("calculate_savings_priority_allocation", {"period": period})]
    elif state.intent == "category_savings_check":
        cats = [c for c in ("Shopping", "Food", "Transport", "Entertainment", "Utilities", "Housing", "Health", "Education") if c.casefold() in text]
        state.tool_calls = [ToolCall("evaluate_category_savings", {"period": period, "categories": cats or ["Shopping", "Food"]})]
    elif state.intent == "tutorial":
        state.tool_calls = [ToolCall("get_app_tutorial", {})]
    return state
