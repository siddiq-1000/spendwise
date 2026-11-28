from app.agent.state import AgentState, ToolCall
from app.agent.verifier import verify


def test_verifier_checks_month_comparison_arithmetic():
    state = AgentState(query="Compare the months", requested_period="2026-11")
    state.tool_calls = [ToolCall("compare_months", {"current_period": "2026-11", "previous_period": "2026-10"})]
    state.tool_results["compare_months"] = {
        "current_period": "2026-11", "previous_period": "2026-10",
        "current_expenses": 125.0, "previous_expenses": 100.0, "change": 25.0,
        "change_percent": 25.0,
        "category_changes": [{"category": "Food", "current": 125.0, "previous": 100.0, "change": 25.0}],
    }
    assert verify(state) is True
    state.tool_results["compare_months"]["change"] = 24.0
    assert verify(state) is False


def test_verifier_checks_category_percentages():
    state = AgentState(query="Category breakdown", requested_period="2026-11")
    state.tool_calls = [ToolCall("analyze_category_spending", {"period": "2026-11"})]
    state.tool_results["analyze_category_spending"] = {
        "period": "2026-11",
        "items": [
            {"category": "Food", "amount": 75.0, "percent": 75.0},
            {"category": "Transport", "amount": 25.0, "percent": 25.0},
        ],
    }
    assert verify(state) is True
    state.tool_results["analyze_category_spending"]["items"][0]["percent"] = 65.0
    state.tool_results["analyze_category_spending"]["items"][1]["percent"] = 35.0
    assert verify(state) is False


def test_no_prediction_still_requires_the_correct_forecast_target():
    state = AgentState(query="Forecast next month", requested_period="2026-11")
    state.tool_calls = [ToolCall("forecast_monthly_spending", {"reference_period": "2026-11"})]
    state.tool_results["forecast_monthly_spending"] = {"target_period": "2026-12", "history": [], "history_months": 0, "prediction": None, "range": None, "note": "Insufficient observed history"}
    assert verify(state) is True
    state.tool_results["forecast_monthly_spending"]["target_period"] = "2027-01"
    assert verify(state) is False
