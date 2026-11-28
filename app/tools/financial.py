from __future__ import annotations

from sqlalchemy.orm import Session

from app.services.analytics import anomalies, budget_status, category_spending, compare_months, forecast, monthly_summary, saving_recommendations


def run_tool(session: Session, name: str, arguments: dict):
    if name == "calculate_monthly_summary":
        return monthly_summary(session, arguments["period"], arguments.get("category"))
    if name == "analyze_category_spending":
        return {"period": arguments["period"], "items": category_spending(session, arguments["period"])}
    if name == "compare_months":
        return compare_months(session, arguments["current_period"], arguments["previous_period"], arguments.get("category"))
    if name == "check_budget_status":
        return {"period": arguments["period"], "items": budget_status(session, arguments["period"])}
    if name == "detect_unusual_transactions":
        return anomalies(session, arguments["period"])
    if name == "forecast_monthly_spending":
        return forecast(session, arguments["reference_period"])
    if name == "generate_saving_recommendations":
        return saving_recommendations(session, arguments["period"])
    raise ValueError(f"Unregistered agent tool: {name}")
