from __future__ import annotations

import calendar
import re
from datetime import date

from app.agent.state import AgentState
from app.schemas import CATEGORIES

MONTHS = {name.casefold(): number for number, name in enumerate(calendar.month_name) if name}
MONTHS.update({name.casefold(): number for number, name in enumerate(calendar.month_abbr) if name})
MONTH_PATTERN = "|".join(sorted(MONTHS, key=len, reverse=True))
WEEKDAY_PATTERN = r"(?:mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs(?:day)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)"
ALIASES = {
    "groceries": "Food", "grocery": "Food", "dining": "Food", "restaurant": "Food",
    "commute": "Transport", "travel": "Transport", "books": "Education", "rent": "Housing",
    "bills": "Utilities", "medical": "Health", "movies": "Entertainment",
}


def shift_period(period: str, delta: int) -> str:
    year, month = map(int, period.split("-"))
    if not 1 <= year <= 9999 or not 1 <= month <= 12:
        raise ValueError("Period must be a valid calendar month")
    absolute = year * 12 + month - 1 + delta
    shifted_year, shifted_month = absolute // 12, absolute % 12 + 1
    if not 1 <= shifted_year <= 9999:
        raise ValueError("Period shift exceeds the supported calendar bounds")
    return f"{shifted_year:04d}-{shifted_month:02d}"


def parse_period(query: str, default_period: str, today: date | None = None) -> tuple[str | None, str | None]:
    today = today or date.today()
    text = query.casefold()
    clarification = "I can analyze calendar months. Which month (for example, November 2026) did you mean?"
    invalid_period = "I couldn't resolve that date. Please use a valid month between 1900-01 and 9999-12."

    # Explicit day-level dates and weekdays are outside the monthly query contract.
    if re.search(r"\b\d{4,}-\d{1,2}-\d{1,2}\b|\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b", text):
        return None, clarification
    if re.search(rf"\b\d{{1,2}}(?:st|nd|rd|th)?\s+(?:{MONTH_PATTERN})\b|\b(?:{MONTH_PATTERN})\.?\s+\d{{1,2}}(?:st|nd|rd|th)?\b", text):
        return None, clarification
    if re.search(rf"\b{WEEKDAY_PATTERN}\.?\b(?:'s)?", text):
        return None, clarification

    # Validate every ISO month token, including a second period in a comparison.
    iso_matches = list(re.finditer(r"\b(\d{4,})-(\d{1,2})\b", text))
    for match in iso_matches:
        year_text, month_text = match.groups()
        year, month = int(year_text), int(month_text)
        if len(year_text) != 4 or not 1900 <= year <= 9999 or not 1 <= month <= 12:
            return None, invalid_period
    # Named month/year references must not silently degrade to the current year.
    named_year_pattern = rf"\b(?:{MONTH_PATTERN})\.?\s+(\d{{4,}})\b|\b(\d{{4,}})\s+(?:{MONTH_PATTERN})\b"
    for match in re.finditer(named_year_pattern, text):
        year_text = match.group(1) or match.group(2)
        year = int(year_text)
        if len(year_text) != 4 or not 1900 <= year <= 9999:
            return None, invalid_period

    if re.search(r"\b(?:today|yesterday|tomorrow|tonight|weekend|daily|weekly|this morning|this afternoon|this evening|last night|last year|this year|past year|last quarter|this quarter|past quarter|past month|this week|next week|coming week|week to date|q[1-4]|(?:last|past|previous|prior)\s+(?:\d+\s+)?(?:days?|weeks?)|(?:last|past|previous|prior)\s+\d+\s+months?)\b", text):
        return None, clarification
    if iso_matches:
        match = iso_matches[0]
        return f"{int(match.group(1)):04d}-{int(match.group(2)):02d}", None

    if re.search(r"\b(last|previous|prior)\s+month\b", text):
        try:
            shifted = shift_period(default_period, -1)
            if int(shifted[:4]) < 1900:
                return None, invalid_period
            return shifted, None
        except ValueError:
            return None, clarification
    if re.search(r"\b(this|current|present)\s+month\b", text):
        return default_period, None
    if re.search(r"\bnext\s+month\b", text):
        try:
            return shift_period(default_period, 1), None
        except ValueError:
            return None, "I can't resolve a month beyond December 9999. Please choose a supported calendar month."

    match = re.search(rf"\b({MONTH_PATTERN})\.?\s*(\d{{4}})?\b|\b(\d{{4}})\s+({MONTH_PATTERN})\b", text)
    if match:
        month_text = match.group(1) or match.group(4)
        year_text = match.group(2) or match.group(3)
        month = MONTHS[month_text.rstrip(".")]
        year = int(year_text) if year_text else today.year
        if not 1900 <= year <= 9999:
            return None, invalid_period
        return f"{year:04d}-{month:02d}", None

    unsupported_time = (
        r"\b(?:today|yesterday|tomorrow|tonight|this morning|this afternoon|this evening|"
        r"last night|last day|past day|previous day|prior day|next day|this weekend|last weekend|weekend|"
        r"last week|this week|past week|previous week|prior week|next week|coming week|week to date|"
        r"past \d+ days?|last \d+ days?|previous \d+ days?|prior \d+ days?|"
        r"past \d+ weeks?|last \d+ weeks?|previous \d+ weeks?|prior \d+ weeks?|"
        r"last year|this year|past year|last quarter|this quarter|past quarter|past month|past \d+ months?|"
        r"last \d+ months?|previous \d+ months?|prior \d+ months?|in \d{4}|q[1-4]|daily|weekly)\b"
    )
    if re.search(unsupported_time, text) or re.search(r"\bsince\b", text):
        return None, clarification
    # A bare or malformed year should not be mistaken for the requested month.
    if re.search(r"\b\d{4,}\b", text):
        return None, clarification
    return default_period, None


def parse_category(query: str) -> str | None:
    text = query.casefold()
    for category in sorted(CATEGORIES, key=len, reverse=True):
        if re.search(rf"\b{re.escape(category.casefold())}\b", text):
            return category
    for alias, canonical in ALIASES.items():
        if re.search(rf"\b{re.escape(alias)}\b", text):
            return canonical
    return None


def understand(state: AgentState) -> AgentState:
    text = " ".join(state.query.casefold().split())
    period, clarification = parse_period(text, state.requested_period)
    state.resolved_period = period
    state.clarification = clarification
    state.category = parse_category(text)

    if any(word in text for word in ("tutorial", "how do i use", "how to use", "getting started", "walkthrough")):
        state.intent = "tutorial"
    elif any(word in text for word in ("priorit", "myself", "friends", "allocat")) and any(word in text for word in ("save", "saving", "savings", "allocat")):
        state.intent = "savings_priority_plan"
    elif any(word in text for word in ("goal", "goals", "trip", "vacation")):
        state.intent = "savings_goals"
    elif any(word in text for word in ("save", "saving", "savings")) and any(word in text for word in ("predict", "next month", "forecast", "target", "how much can i save")):
        state.intent = "savings_forecast"
    elif any(word in text for word in ("shopping", "food")) and any(word in text for word in ("save", "saving", "savings", "track", "working", "same thing")):
        state.intent = "category_savings_check"
    elif any(word in text for word in ("forecast", "predict", "next month", "estimate", "project")):
        state.intent = "forecast"
    elif any(word in text for word in ("unusual", "anomal", "suspicious", "outlier")):
        state.intent = "anomalies"
    elif any(word in text for word in ("budget", "within my budget", "left to spend", "can i spend")):
        state.intent = "budget_status"
    elif any(word in text for word in ("save", "saving", "cut back", "reduce spending", "save money")):
        state.intent = "saving_suggestions"
    elif any(word in text for word in ("compare", "compared", "increase", "increased", "decrease", "decreased", "more than", "less than", "why has", "why did i spend", "spending more")):
        state.intent = "month_comparison"
    elif any(word in text for word in ("highest category", "top categor", "category breakdown", "by category", "which categor")):
        state.intent = "category_spending"
    elif any(word in text for word in ("how much", "total", "spent", "spending", "expenses", "expense", "income", "earned", "earnings", "balance", "money left")):
        state.intent = "monthly_summary"
    else:
        state.intent = "unsupported"
        state.clarification = state.clarification or "I can answer monthly totals, category spending, comparisons, budgets, unusual transactions, forecasts, and saving prompts. What would you like to know?"

    mentions_two_months = len(re.findall(rf"\b(?:{MONTH_PATTERN})\b|\b\d{{4}}-\d{{1,2}}\b", text)) >= 2
    if mentions_two_months and state.intent != "month_comparison":
        state.clarification = "I can analyze one calendar month or compare two named months. Which specific month(s) should I use?"
    if (" since " in f" {text} " or (re.search(r"\b(?:between|from)\b.*\b(?:and|to|through|until)\b", text) and state.intent != "month_comparison")):
        state.clarification = "I can analyze one calendar month or compare two named months. Which specific month(s) should I use?"
    if state.intent == "month_comparison" and mentions_two_months and not re.search(r"\b(?:19|20)\d{2}\b", text) and re.search(r"\b(?:dec|december)\b.*\b(?:jan|january)\b", text):
        state.clarification = "Please name the year for a December/January comparison so I don't assume the wrong year boundary."
    if state.intent == "month_comparison" and not re.search(r"\b(last|previous|prior)\s+month\b", text) and not any(x in text for x in ("compare", "compared", "increase", "increased", "decrease", "decreased", "more than", "less than", "why")):
        state.clarification = "Which two calendar months should I compare?"
    if any(x in text for x in ("next year", "every day", "this week", "weekly", "last week", "last 30 days")):
        state.clarification = "I support calendar-month summaries, comparisons, budgets, anomalies, and forecasts. Please name a month."
    return state
