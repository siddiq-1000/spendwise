from __future__ import annotations

import math
from typing import TypeGuard

from app.agent.state import AgentState
from app.agent.understand import shift_period


def _finite_number(value: object) -> TypeGuard[int | float]:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(float(value))


def _numbers(*values: object) -> tuple[float, ...] | None:
    if not all(_finite_number(value) for value in values):
        return None
    return tuple(float(value) for value in values)  # type: ignore[arg-type]


def _close(left: float, right: float, tolerance: float = 0.02) -> bool:
    return abs(left - right) <= tolerance


def verify(state: AgentState) -> bool:
    """Verify tool periods, numeric validity, internal arithmetic, and uncertainty claims."""
    if not state.tool_calls:
        return False
    for call in state.tool_calls:
        result = state.tool_results.get(call.name)
        if not isinstance(result, dict):
            return False
        if call.name == "calculate_monthly_summary":
            if result.get("period") != call.arguments["period"]:
                return False
            if result.get("category") != call.arguments.get("category"):
                return False
            amounts = _numbers(result.get("expenses"), result.get("income"))
            if amounts is None or min(amounts) < 0:
                return False
        elif call.name == "analyze_category_spending":
            items = result.get("items")
            if result.get("period") != call.arguments["period"] or not isinstance(items, list):
                return False
            shares, amounts = [], []
            for item in items:
                pair = _numbers(item.get("amount"), item.get("percent"))
                if pair is None or min(pair) < 0:
                    return False
                amounts.append(pair[0])
                shares.append(pair[1])
            total = sum(amounts)
            if total > 0 and any(not _close(share, amount / total * 100, 0.05) for share, amount in zip(shares, amounts)):
                return False
            if items and not _close(sum(shares), 100, 0.1):
                return False
        elif call.name == "compare_months":
            if result.get("current_period") != call.arguments["current_period"] or result.get("previous_period") != call.arguments["previous_period"]:
                return False
            totals = _numbers(result.get("current_expenses"), result.get("previous_expenses"), result.get("change"))
            if totals is None:
                return False
            current, previous, change = totals
            if min(current, previous) < 0 or not _close(current - previous, change):
                return False
            details = result.get("category_changes")
            if not isinstance(details, list):
                return False
            detail_changes = []
            for row in details:
                values = _numbers(row.get("current"), row.get("previous"), row.get("change"))
                if values is None or min(values[:2]) < 0 or not _close(values[0] - values[1], values[2]):
                    return False
                detail_changes.append(values[2])
            if not _close(sum(detail_changes), change):
                return False
            percent = result.get("change_percent")
            if previous == 0:
                if percent is not None:
                    return False
            else:
                percent_value = _numbers(percent)
                if percent_value is None or not _close(percent_value[0], change / previous * 100, 0.05):
                    return False
        elif call.name == "check_budget_status":
            items = result.get("items")
            if result.get("period") != call.arguments["period"] or not isinstance(items, list):
                return False
            for item in items:
                values = _numbers(item.get("limit"), item.get("spent"), item.get("remaining"), item.get("percent"))
                if values is None:
                    return False
                limit, spent, remaining, percent = values
                if limit <= 0 or spent < 0 or not _close(limit - spent, remaining) or not _close(spent / limit * 100, percent, 0.05):
                    return False
                expected = "exceeded" if percent >= 100 else "warning" if percent >= 80 else "safe"
                if item.get("status") != expected:
                    return False
        elif call.name == "detect_unusual_transactions":
            items = result.get("items")
            if not isinstance(items, list) or not result.get("method") or not result.get("note"):
                return False
            for item in items:
                amount = _numbers(item.get("amount"))
                if amount is None or amount[0] <= 0 or not item.get("reason"):
                    return False
        elif call.name == "forecast_monthly_spending":
            history = result.get("history")
            count = result.get("history_months")
            if result.get("target_period") != shift_period(call.arguments["reference_period"], 1):
                return False
            if not isinstance(history, list) or not isinstance(count, int) or count != len(history) or not result.get("note"):
                return False
            values = []
            for item in history:
                amount = _numbers(item.get("expenses"))
                if not item.get("period") or amount is None or amount[0] <= 0:
                    return False
                values.append(amount[0])
            periods = [item["period"] for item in history]
            if periods != sorted(set(periods)):
                return False
            prediction, range_data = result.get("prediction"), result.get("range")
            if prediction is None:
                return range_data is None and count < 3
            prediction_value = _numbers(prediction)
            if count < 3 or prediction_value is None or prediction_value[0] < 0 or not isinstance(range_data, dict):
                return False
            bounds = _numbers(range_data.get("low"), range_data.get("high"))
            if bounds is None or bounds[0] < 0 or bounds[0] > prediction_value[0] or prediction_value[0] > bounds[1]:
                return False
            if "confidence interval" not in result["note"].casefold():
                return False
            if result.get("target_period") != shift_period(call.arguments["reference_period"], 1):
                return False
        elif call.name == "generate_saving_recommendations":
            suggestions = result.get("suggestions")
            if not isinstance(suggestions, list) or not result.get("note"):
                return False
            for item in suggestions:
                actual = _numbers(item.get("actual_spent"))
                if not item.get("suggestion") or actual is None or actual[0] < 0:
                    return False
        elif call.name == "predict_next_month_savings":
            nums = _numbers(result.get("projected_income"), result.get("projected_expenses"), result.get("projected_savings"), result.get("savings_target"))
            if nums is None or not result.get("target_period"):
                return False
        elif call.name == "analyze_savings_goals":
            if not isinstance(result.get("items"), list) or not _finite_number(result.get("monthly_net_savings")):
                return False
        elif call.name == "calculate_savings_priority_allocation":
            nums = _numbers(result.get("myself_amount"), result.get("friends_amount"), result.get("allocated_pool"))
            if nums is None or (result.get("myself_percent", 0) + result.get("friends_percent", 0) != 100):
                return False
        elif call.name == "evaluate_category_savings":
            if not isinstance(result.get("items"), list) or not result.get("period"):
                return False
        elif call.name == "get_app_tutorial":
            if not isinstance(result.get("steps"), list) or not result["steps"]:
                return False
        else:
            return False
    return True
