from __future__ import annotations

import calendar
from collections import defaultdict
from datetime import date
from statistics import median
from typing import Any

import numpy as np
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.agent.understand import shift_period
from app.models import Budget, SavingsGoal, SavingsPriority, Transaction
from app.services.money import rupees


def period_bounds(period: str) -> tuple[date, date]:
    year, month = map(int, period.split("-"))
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, 1), date(year, month, last_day)


def expense_total(session: Session, period: str, category: str | None = None) -> int:
    start, end = period_bounds(period)
    query = select(func.coalesce(func.sum(Transaction.amount_paise), 0)).where(
        Transaction.transaction_type == "expense",
        Transaction.transaction_date >= start,
        Transaction.transaction_date <= end,
    )
    if category and category != "Overall":
        query = query.where(Transaction.category == category)
    return int(session.scalar(query) or 0)


def income_total(session: Session, period: str) -> int:
    start, end = period_bounds(period)
    value = session.scalar(select(func.coalesce(func.sum(Transaction.amount_paise), 0)).where(
        Transaction.transaction_type == "income",
        Transaction.transaction_date >= start,
        Transaction.transaction_date <= end,
    ))
    return int(value or 0)


def _period_transactions(session: Session, period: str, transaction_type: str | None = None) -> list[Transaction]:
    start, end = period_bounds(period)
    query = select(Transaction).where(Transaction.transaction_date >= start, Transaction.transaction_date <= end)
    if transaction_type:
        query = query.where(Transaction.transaction_type == transaction_type)
    return list(session.scalars(query.order_by(Transaction.transaction_date, Transaction.id)))


def budget_status(session: Session, period: str) -> list[dict[str, Any]]:
    budgets = session.scalars(select(Budget).where(Budget.period == period).order_by(Budget.category)).all()
    results = []
    for budget in budgets:
        spent_paise = expense_total(session, period, budget.category)
        percent = spent_paise / budget.limit_paise * 100
        results.append({"id": budget.id, "period": budget.period, "category": budget.category, "limit": rupees(budget.limit_paise), "spent": rupees(spent_paise), "remaining": rupees(budget.limit_paise - spent_paise), "percent": round(percent, 2), "status": "exceeded" if percent >= 100 else "warning" if percent >= 80 else "safe", "is_demo": budget.is_demo})
    return results


def monthly_summary(session: Session, period: str, category: str | None = None) -> dict[str, Any]:
    expenses_scope = "selected_category_in_period" if category and category != "Overall" else "all_categories_in_period"
    return {"period": period, "category": category, "expenses": rupees(expense_total(session, period, category)), "expenses_scope": expenses_scope, "income": rupees(income_total(session, period)), "income_scope": "all_categories_in_period"}


def category_spending(session: Session, period: str) -> list[dict[str, Any]]:
    totals: dict[str, int] = defaultdict(int)
    for transaction in _period_transactions(session, period, "expense"):
        totals[transaction.category] += transaction.amount_paise
    whole = sum(totals.values())
    return [{"category": name, "amount": rupees(amount), "percent": round(amount / whole * 100, 2) if whole else 0.0} for name, amount in sorted(totals.items(), key=lambda item: (-item[1], item[0]))]


def compare_months(session: Session, current_period: str, previous_period: str, category: str | None = None) -> dict[str, Any]:
    current = _period_transactions(session, current_period, "expense")
    previous = _period_transactions(session, previous_period, "expense")
    if category:
        current = [row for row in current if row.category == category]
        previous = [row for row in previous if row.category == category]
    current_total = sum(row.amount_paise for row in current)
    previous_total = sum(row.amount_paise for row in previous)
    current_categories: dict[str, int] = defaultdict(int)
    previous_categories: dict[str, int] = defaultdict(int)
    for row in current:
        current_categories[row.category] += row.amount_paise
    for row in previous:
        previous_categories[row.category] += row.amount_paise
    names = set(current_categories) | set(previous_categories)
    changes = [{"category": name, "current": rupees(current_categories[name]), "previous": rupees(previous_categories[name]), "change": rupees(current_categories[name] - previous_categories[name])} for name in names]
    changes.sort(key=lambda row: (-abs(row["change"]), row["category"]))
    current_is_partial = current_period == date.today().strftime("%Y-%m")
    return {
        "current_period": current_period,
        "previous_period": previous_period,
        "current_expenses": rupees(current_total),
        "previous_expenses": rupees(previous_total),
        "change": rupees(current_total - previous_total),
        "change_percent": round((current_total - previous_total) / previous_total * 100, 2) if previous_total else None,
        "category_changes": changes,
        "note": "The current month is incomplete, so this is a month-to-date versus full prior-month comparison." if current_is_partial else None,
    }


def dashboard(session: Session, period: str) -> dict[str, Any]:
    _, end = period_bounds(period)
    today = date.today()
    expenses_paise, income_paise = expense_total(session, period), income_total(session, period)
    previous_paise = expense_total(session, shift_period(period, -1))
    budgets, cats = budget_status(session, period), category_spending(session, period)
    overall = next((item for item in budgets if item["category"] == "Overall"), None)
    trend = [{"period": month, "expenses": rupees(expense_total(session, month)), "income": rupees(income_total(session, month))} for offset in range(-6, 1) for month in [shift_period(period, offset)]]
    daily_totals: dict[int, int] = defaultdict(int)
    for row in _period_transactions(session, period, "expense"):
        daily_totals[row.transaction_date.day] += row.amount_paise
    days_to_show = min(today.day, end.day) if period == today.strftime("%Y-%m") else end.day
    daily = [{"day": day, "amount": rupees(daily_totals[day])} for day in range(1, days_to_show + 1)]
    recent = session.scalars(select(Transaction).order_by(Transaction.transaction_date.desc(), Transaction.id.desc()).limit(8)).all()
    demo_count = int(session.scalar(select(func.count(Transaction.id)).where(Transaction.is_demo.is_(True))) or 0)
    return {"period": period, "expenses": rupees(expenses_paise), "income": rupees(income_paise), "balance": rupees(income_paise - expenses_paise), "overall_budget": overall["limit"] if overall else None, "remaining_budget": overall["remaining"] if overall else None, "change_percent": round((expenses_paise - previous_paise) / previous_paise * 100, 2) if previous_paise else None, "categories": cats, "trend": trend, "daily": daily, "budgets": budgets, "recent_transactions": [serialize_transaction(row) for row in recent], "demo_count": demo_count}


def serialize_transaction(row: Transaction) -> dict[str, Any]:
    return {"id": row.id, "sync_id": row.sync_id, "revision": row.revision, "is_deleted": row.is_deleted, "description": row.description, "amount": rupees(row.amount_paise), "amount_paise": row.amount_paise, "transaction_type": row.transaction_type, "category": row.category, "transaction_date": row.transaction_date.isoformat(), "merchant": row.merchant, "notes": row.notes, "category_source": row.category_source, "is_demo": row.is_demo}


def anomalies(session: Session, period: str) -> dict[str, Any]:
    all_expenses = list(session.scalars(select(Transaction).where(Transaction.transaction_type == "expense").order_by(Transaction.transaction_date, Transaction.id)))
    target = [row for row in all_expenses if row.transaction_date.strftime("%Y-%m") == period]
    enough_data = len(all_expenses) >= 30
    forest_labels: dict[int, int] = {}
    if enough_data:
        from sklearn.ensemble import IsolationForest
        features = np.array([[np.log1p(row.amount_paise / 100)] for row in all_expenses], dtype=float)
        # sklearn accepts float contamination; the installed third-party stub infers str only.
        labels = IsolationForest(n_estimators=100, contamination=0.08, random_state=17).fit_predict(features)  # pyright: ignore[reportArgumentType]
        forest_labels = {row.id: int(label) for row, label in zip(all_expenses, labels)}
    by_category: dict[str, list[int]] = defaultdict(list)
    for row in all_expenses:
        by_category[row.category].append(row.amount_paise)
    global_values = [row.amount_paise for row in all_expenses]
    findings = []
    for row in target:
        peers = list(by_category[row.category])
        if row.amount_paise in peers:
            peers.remove(row.amount_paise)
        basis = peers if len(peers) >= 4 else global_values
        basis_name = f"{row.category} transactions" if basis is peers else "all expense transactions (category history is sparse)"
        if len(basis) < 4:
            continue
        center = float(median(basis))
        mad = float(median([abs(value - center) for value in basis]))
        q1, q3 = (float(value) for value in np.percentile(sorted(basis), [25, 75]))
        scale = max(1.4826 * mad, (q3 - q1) / 1.349, center * 0.05, 10000.0)
        robust_z = (row.amount_paise - center) / scale
        evidence = robust_z >= 3.0
        unusual = evidence and (forest_labels.get(row.id) == -1 if enough_data else True)
        if unusual:
            findings.append({"id": row.id, "description": row.description, "amount": rupees(row.amount_paise), "category": row.category, "transaction_date": row.transaction_date.isoformat(), "reason": f"{rupees(row.amount_paise):.2f} is about {robust_z:.1f} robust scale units above the {basis_name} median of {rupees(int(center)):.2f}.", "is_demo": row.is_demo})
    method = "IsolationForest candidate screening plus per-category median/MAD evidence" if enough_data else "Low-data robust per-category median/MAD rule (not a trained anomaly model)"
    note = "Flags are review candidates, not proof of fraud; the trained model candidate and a high category-relative amount are both required." if enough_data else "History is limited, so this uses a conservative robust rule and may miss unusual items. A flag is only a review prompt."
    if not target:
        note = "No expense transactions were recorded in this month; no anomaly observation was fabricated."
    return {"items": findings, "method": method, "note": note}


def forecast(session: Session, reference_period: str) -> dict[str, Any]:
    try:
        target_period = shift_period(reference_period, 1)
    except ValueError as exc:
        raise ValueError("Forecast target month exceeds the supported calendar year 9999") from exc
    current_month_start = period_bounds(date.today().strftime("%Y-%m"))[0]
    target_month_start = period_bounds(target_period)[0]
    cutoff = min(current_month_start, target_month_start)
    rows = list(session.scalars(select(Transaction).where(Transaction.transaction_type == "expense", Transaction.transaction_date < cutoff).order_by(Transaction.transaction_date)))
    totals: dict[str, int] = defaultdict(int)
    for row in rows:
        totals[row.transaction_date.strftime("%Y-%m")] += row.amount_paise
    history = [{"period": period, "expenses": rupees(amount)} for period, amount in sorted(totals.items()) if amount > 0]
    history_months = len(history)
    base = {"prediction": None, "target_period": target_period, "method": "simple-linear-regression", "history": history, "note": "At least three complete observed expense months before the target are needed; no zero-data months are invented.", "history_months": history_months, "range": None}
    if history_months < 3:
        return base
    y = np.array([item["expenses"] for item in history], dtype=float)
    def month_index(period: str) -> int:
        year, month = map(int, period.split("-"))
        return year * 12 + month - 1

    origin = month_index(history[0]["period"])
    x = np.array([month_index(item["period"]) - origin for item in history], dtype=float)
    target_x = month_index(target_period) - origin
    slope, intercept = np.polyfit(x, y, 1)
    raw_prediction = float(slope * target_x + intercept)
    upper_cap = max(float(np.max(y)) * 2.0, float(np.median(y)))
    prediction = min(max(0.0, raw_prediction), upper_cap)
    residuals = y - (slope * x + intercept)
    residual_spread = float(np.sqrt(np.mean(residuals ** 2)))
    base.update({"prediction": round(prediction, 2), "note": "Estimate from simple linear regression on observed complete expense months only. The range is historical residual spread, not a confidence interval; incomplete current-month spending is excluded.", "range": {"low": round(max(0.0, prediction - residual_spread), 2), "high": round(min(upper_cap, prediction + residual_spread), 2)}})
    return base


def saving_recommendations(session: Session, period: str) -> dict[str, Any]:
    categories, budgets = category_spending(session, period), budget_status(session, period)
    budget_by_category = {item["category"]: item for item in budgets}
    suggestions = []
    for item in categories:
        budget = budget_by_category.get(item["category"])
        if budget and budget["status"] in ("warning", "exceeded"):
            suggestions.append({"category": item["category"], "actual_spent": item["amount"], "budget": budget["limit"], "status": budget["status"], "suggestion": f"Review optional {item['category'].lower()} purchases: recorded spending is {budget['percent']:.1f}% of its monthly limit."})
    if not suggestions and categories:
        top = categories[0]
        budget = budget_by_category.get(top["category"], {})
        suggestions.append({"category": top["category"], "actual_spent": top["amount"], "budget": budget.get("limit"), "status": budget.get("status", "no_category_budget"), "suggestion": f"Review recurring or discretionary {top['category'].lower()} spending, the largest recorded category this month ({top['percent']:.1f}% of expenses)."})
    return {"period": period, "suggestions": suggestions[:3], "note": "Practical prompts based only on recorded expenses and budget progress; not guaranteed financial advice."}


def _shift_period_ym(period: str, delta: int) -> str:
    year, month = map(int, period.split("-"))
    absolute = year * 12 + month - 1 + delta
    return f"{absolute // 12:04d}-{absolute % 12 + 1:02d}"


def predict_next_month_savings(session: Session, reference_period: str) -> dict:
    fc = forecast(session, reference_period)
    target_period = fc["target_period"]
    ref_summary = monthly_summary(session, reference_period)
    income_samples: list[float] = []
    for item in fc.get("history", []):
        s = monthly_summary(session, item["period"])
        if s["income"] > 0:
            income_samples.append(s["income"])
    if ref_summary["income"] > 0:
        income_samples.append(ref_summary["income"])
    projected_income = round(sum(income_samples) / len(income_samples), 2) if income_samples else 0.0
    projected_expenses = fc["prediction"] if fc["prediction"] is not None else ref_summary["expenses"]
    projected_savings = round(projected_income - projected_expenses, 2)

    priority = session.scalar(select(SavingsPriority))
    custom_target = rupees(priority.monthly_target_paise) if priority and priority.monthly_target_paise > 0 else 0.0
    savings_target = custom_target if custom_target > 0 else round(max(0.0, projected_income * 0.2), 2)
    target_source = "user_target" if custom_target > 0 else "suggested_20_percent"
    target_gap = round(projected_savings - savings_target, 2)
    return {
        "reference_period": reference_period,
        "target_period": target_period,
        "projected_income": projected_income,
        "projected_expenses": round(projected_expenses, 2),
        "projected_savings": projected_savings,
        "savings_target": savings_target,
        "target_source": target_source,
        "target_gap": target_gap,
        "on_track": projected_savings >= savings_target,
        "note": "Estimate based on recorded income and forecasted expenses; not a guaranteed bank balance.",
    }


def analyze_savings_goals(session: Session, period: str) -> dict:
    goals = session.scalars(select(SavingsGoal).order_by(SavingsGoal.id.desc())).all()
    summary = monthly_summary(session, period)
    monthly_net = max(0.0, round(summary["income"] - summary["expenses"], 2))
    items = []
    for row in goals:
        target = rupees(row.target_paise)
        saved = rupees(row.saved_paise)
        remaining = round(max(0.0, target - saved), 2)
        percent = round(min(100.0, (saved / target) * 100), 1) if target > 0 else 0.0
        est_months = round(remaining / monthly_net, 1) if monthly_net > 0 and remaining > 0 else (0.0 if remaining == 0 else None)
        items.append({
            "id": row.id,
            "title": row.title,
            "target": target,
            "saved": saved,
            "remaining": remaining,
            "percent": percent,
            "target_period": row.target_period,
            "priority_bucket": row.priority_bucket,
            "estimated_months": est_months,
        })
    return {
        "period": period,
        "monthly_net_savings": monthly_net,
        "items": items,
        "note": "Goal progress is based on saved amounts you recorded and current monthly net flow.",
    }


def calculate_savings_priority_allocation(session: Session, period: str) -> dict:
    priority = session.scalar(select(SavingsPriority))
    myself_pct = priority.myself_percent if priority else 70
    friends_pct = priority.friends_percent if priority else 30
    target_amount = rupees(priority.monthly_target_paise) if priority and priority.monthly_target_paise > 0 else 0.0
    summary = monthly_summary(session, period)
    monthly_net = max(0.0, round(summary["income"] - summary["expenses"], 2))
    pool = target_amount if target_amount > 0 else monthly_net
    myself_amount = round(pool * (myself_pct / 100.0), 2)
    friends_amount = round(pool - myself_amount, 2)
    return {
        "period": period,
        "monthly_target": target_amount,
        "monthly_net_savings": monthly_net,
        "allocated_pool": pool,
        "myself_percent": myself_pct,
        "friends_percent": friends_pct,
        "myself_amount": myself_amount,
        "friends_amount": friends_amount,
        "note": "Allocations split your monthly savings target (or net flow if no target is set) by your Myself/Friends priority percentages.",
    }


def evaluate_category_savings(session: Session, period: str, categories: list[str] | None = None) -> dict:
    selected = categories or ["Shopping", "Food"]
    prev_period = _shift_period_ym(period, -1)
    budgets = {item["category"]: item for item in budget_status(session, period)}
    items = []
    for cat in selected:
        cur = monthly_summary(session, period, cat)["expenses"]
        prev = monthly_summary(session, prev_period, cat)["expenses"]
        diff = round(cur - prev, 2)
        saved_vs_last = round(prev - cur, 2)
        budget = budgets.get(cat)
        working_well = diff <= 0 and (budget is None or budget["status"] != "exceeded")
        items.append({
            "category": cat,
            "current_spent": cur,
            "previous_spent": prev,
            "change": diff,
            "saved_vs_last_month": saved_vs_last,
            "budget_limit": budget["limit"] if budget else None,
            "budget_status": budget["status"] if budget else "no_budget",
            "working_well": working_well,
        })
    return {
        "period": period,
        "previous_period": prev_period,
        "items": items,
        "note": "Compares this month's category spending against last month and any category budget.",
    }


def get_app_tutorial() -> dict:
    return {
        "steps": [
            "1. Add Income & Expenses: Open Transactions and click 'Add transaction' (or 'Import CSV' for bulk upload).",
            "2. Set Monthly Budgets & Trip Goals: Open Budgets to set category limits, add savings goals (e.g. Trip), and set your monthly savings target.",
            "3. Set Savings Priorities: On Budgets, choose how to split monthly savings between Myself and Friends (must total 100%).",
            "4. Check Insights: Review anomaly flags and next-month expense forecasts on Insights.",
            "5. Ask Spendwise: Ask about monthly totals, savings predictions, trip goals, Myself vs Friends splits, or Shopping/Food savings.",
        ],
        "note": "All answers are calculated directly from your stored records—no external LLM API key is required.",
    }
