from __future__ import annotations

from app.agent.state import AgentState
from app.services.money import money_text


def compose_response(state: AgentState) -> str:
    result = next(iter(state.tool_results.values()), {})
    if state.intent == "monthly_summary":
        if result.get("category"):
            return f"In {result['period']}, recorded {result['category']} expenses are {money_text(round(result['expenses'] * 100))}. This includes expense transactions only."
        expenses_paise = round(result["expenses"] * 100)
        income_paise = round(result["income"] * 100)
        net_paise = income_paise - expenses_paise
        return f"In {result['period']}, recorded expenses are {money_text(expenses_paise)} and recorded income is {money_text(income_paise)}. Recorded net flow (income minus expenses) is {money_text(net_paise)}. This is not your bank balance; unrecorded cash, assets and debts are not included."
    if state.intent == "category_spending":
        items = result["items"]
        if not items:
            return f"No expenses are recorded for {result['period']}."
        top = items[0]
        return f"The largest category in {result['period']} is {top['category']} at {money_text(round(top['amount'] * 100))} ({top['percent']:.1f}% of recorded expenses)."
    if state.intent == "month_comparison":
        change = result["change"]
        direction = "higher" if change > 0 else "lower" if change < 0 else "unchanged"
        answer = f"Recorded expenses in {result['current_period']} are {money_text(round(result['current_expenses'] * 100))}, {money_text(round(abs(change) * 100))} {direction} than {result['previous_period']} ({money_text(round(result['previous_expenses'] * 100))})."
        changes = result["category_changes"]
        if changes and abs(change) > 0:
            contributors = [row for row in changes if row["change"] != 0][:2]
            if contributors:
                answer += " Largest category movements: " + "; ".join(f"{row['category']} {('+' if row['change'] > 0 else '')}{money_text(round(row['change'] * 100))}" for row in contributors) + "."
        if result.get("note"):
            answer += " " + result["note"]
        if state.category:
            answer = f"For {state.category}, " + answer[0].lower() + answer[1:]
        if result["previous_expenses"] == 0:
            answer += " A percentage change is unavailable because the comparison month has no recorded expenses."
        return answer
    if state.intent == "budget_status":
        items = result["items"]
        if state.category:
            items = [item for item in items if item["category"] == state.category]
        if not items:
            target = state.category or "overall/category"
            return f"There is no {target} budget recorded for {result['period']}; I won't infer one."
        return " ".join(f"{item['category']} budget: {money_text(round(item['spent'] * 100))} spent of {money_text(round(item['limit'] * 100))}; {money_text(round(item['remaining'] * 100))} remaining ({item['status']})." for item in items)
    if state.intent == "anomalies":
        items = result["items"]
        if not items:
            return f"No transactions met the review threshold in {state.resolved_period}. {result['note']}"
        first = items[0]
        return f"I found {len(items)} transaction(s) worth reviewing in {state.resolved_period}. The largest flagged example is {first['description']} at {money_text(round(first['amount'] * 100))} ({first['category']}). {result['note']}"
    if state.intent == "forecast":
        prediction = result["prediction"]
        if prediction is None:
            return f"I can't make a reliable expense estimate for {result['target_period']}: only {result['history_months']} complete observed month(s) are available. {result['note']}"
        rng = result["range"]
        return f"Estimated expenses for {result['target_period']}: {money_text(round(prediction * 100))}, with historical residual spread {money_text(round(rng['low'] * 100))}–{money_text(round(rng['high'] * 100))}. This is an estimate, not actual spending or a confidence interval."
    if state.intent == "saving_suggestions":
        ideas = result["suggestions"]
        if not ideas:
            return f"No recorded expenses are available for {state.resolved_period}, so I don't have a grounded saving prompt yet."
        return "Based on recorded spending: " + " ".join(item["suggestion"] for item in ideas) + " These are prompts, not guaranteed savings or financial advice."
    return "I can answer monthly totals, category spending, month comparisons, budget status, unusual-transaction reviews, estimates, and practical saving prompts. Please ask about a calendar month."
