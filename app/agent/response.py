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
    if state.intent == "savings_forecast":
        proj_sav = money_text(round(result["projected_savings"] * 100))
        target = money_text(round(result["savings_target"] * 100))
        inc = money_text(round(result["projected_income"] * 100))
        exp = money_text(round(result["projected_expenses"] * 100))
        gap = money_text(round(abs(result["target_gap"]) * 100))
        status = f"on track (ahead by {gap})" if result["on_track"] else f"short of target by {gap}"
        source_note = "your monthly savings target" if result["target_source"] == "user_target" else "a 20% suggested income target"
        return f"For {result['target_period']}, projected savings are {proj_sav} (projected income {inc} minus projected expenses {exp}). Compared with {source_note} ({target}), you are {status}."
    if state.intent == "savings_goals":
        items = result["items"]
        if not items:
            return "You don't have any savings goals yet. Open Budgets to add a goal (for example, your Trip target) and track your progress."
        parts = []
        for g in items:
            eta = f", ~{g['estimated_months']} month(s) at current net savings" if g["estimated_months"] is not None else ""
            parts.append(f"{g['title']} ({g['priority_bucket']}): {money_text(round(g['saved'] * 100))} saved of {money_text(round(g['target'] * 100))} ({g['percent']:.1f}%, {money_text(round(g['remaining'] * 100))} left{eta}).")
        return " ".join(parts)
    if state.intent == "savings_priority_plan":
        pool = money_text(round(result["allocated_pool"] * 100))
        myself = money_text(round(result["myself_amount"] * 100))
        friends = money_text(round(result["friends_amount"] * 100))
        return f"From your {pool} monthly savings pool in {result['period']}, your priority split allocates {myself} ({result['myself_percent']}%) for Myself and {friends} ({result['friends_percent']}%) for Friends. You can adjust this split anytime in Budgets."
    if state.intent == "category_savings_check":
        parts = []
        for item in result["items"]:
            cur = money_text(round(item["current_spent"] * 100))
            prev = money_text(round(item["previous_spent"] * 100))
            diff = money_text(round(abs(item["change"]) * 100))
            if item["change"] <= 0:
                parts.append(f"{item['category']}: {cur} vs {prev} last month (saved {diff} — doing the same thing is working well).")
            else:
                parts.append(f"{item['category']}: {cur} vs {prev} last month (up {diff} — consider trimming discretionary spend).")
        return " ".join(parts)
    if state.intent == "tutorial":
        return "\n".join(result["steps"]) + "\n" + result["note"]
    return "I can answer monthly totals, category spending, month comparisons, budget status, unusual-transaction reviews, expense & savings forecasts, trip goals, Myself/Friends priorities, category savings, and tutorials."
