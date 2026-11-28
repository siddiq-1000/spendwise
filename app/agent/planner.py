from __future__ import annotations

import re

from app.agent.state import AgentState, ToolCall
from app.agent.understand import MONTHS, shift_period


def _explicit_comparison_periods(query: str, default_year: int) -> tuple[str, str] | None:
    iso = re.findall(r"\b(\d{4})-(0[1-9]|1[0-2])\b", query)
    if len(iso) >= 2:
        pair = (f"{int(iso[0][0]):04d}-{int(iso[0][1]):02d}", f"{int(iso[1][0]):04d}-{int(iso[1][1]):02d}")
    else:
        month_pattern = "|".join(sorted(MONTHS, key=len, reverse=True))
        matches = list(re.finditer(rf"\b({month_pattern})\.?\s*(\d{{4}})?\b", query.casefold()))
        if len(matches) < 2:
            return None
        first, second = matches[:2]
        first_month, second_month = MONTHS[first.group(1).rstrip(".")], MONTHS[second.group(1).rstrip(".")]
        first_year = int(first.group(2)) if first.group(2) else None
        second_year = int(second.group(2)) if second.group(2) else None
        if first_year is None and second_year is None:
            first_year, second_year = default_year, default_year
        elif first_year is None:
            first_year = second_year
        elif second_year is None:
            second_year = first_year
        assert first_year is not None and second_year is not None
        # A Dec-to-Jan comparison without a year on one side crosses a year boundary.
        if first_month == 12 and second_month == 1 and first.group(2) is None:
            first_year -= 1
        elif first_month == 1 and second_month == 12 and second.group(2) is None:
            second_year -= 1
        pair = (f"{first_year:04d}-{first_month:02d}", f"{second_year:04d}-{second_month:02d}")
    if re.search(r"\bfrom\b.*\bto\b", query.casefold()):
        pair = (pair[1], pair[0])
    return pair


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
        explicit_pair = _explicit_comparison_periods(text, int(state.requested_period[:4]))
        if explicit_pair:
            current_period, previous_period = explicit_pair
        elif re.search(r"\b(last|previous|prior)\s+month\b", text):
            current_period = state.requested_period
            previous_period = shift_period(current_period, -1)
        else:
            current_period = period
            previous_period = shift_period(current_period, -1)
        state.tool_calls = [ToolCall("compare_months", {"current_period": current_period, "previous_period": previous_period, "category": state.category})]
    elif state.intent == "budget_status":
        state.tool_calls = [ToolCall("check_budget_status", {"period": period, "category": state.category})]
    elif state.intent == "anomalies":
        state.tool_calls = [ToolCall("detect_unusual_transactions", {"period": period})]
    elif state.intent == "forecast":
        reference = state.requested_period if "next month" in text else period
        state.tool_calls = [ToolCall("forecast_monthly_spending", {"reference_period": reference})]
    elif state.intent == "saving_suggestions":
        state.tool_calls = [ToolCall("generate_saving_recommendations", {"period": period})]
    return state
