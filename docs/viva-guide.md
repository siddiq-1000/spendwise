# Viva guide — Smart Expense Management Agent

## A short explanation

“Spendwise is a Python-based, goal-directed expense-analysis agent. A user enters a supported natural-language question; the agent recognizes its goal and filters, plans the required analysis tools, executes them on SQLite transaction records, verifies the results, and returns a grounded explanation. The interface exposes the intent, selected tools, and warnings so the decision-making can be demonstrated.”

## Why this is an agent, not only an expense tracker

A CRUD tracker stores and displays records. This application also chooses actions based on a request: a comparison question selects month-comparison/category tools, a budget question selects a budget tool, and a prediction question selects the forecast tool. The tools act on the environment—the stored transaction database—and produce observations that the agent checks before responding. The agent's actions are deliberately read-only; making payments is outside its role.

The implementation uses a transparent deterministic interpreter and workflow state machine, not a trained conversational LLM. Classical rule-based agents are a legitimate AI design, but do not claim this parser understands arbitrary language or that it is a generative model. Supported queries and clear limitations are important during the viva.

## Map to standard agent concepts

| Concept | In this project |
|---|---|
| Environment | Transaction and budget records plus the user's request |
| Perception | Request text, selected period, category/date entities |
| Goal | The resolved financial-analysis intent |
| Decision | Tool plan selected from the tool registry |
| Action | Execute database-backed analysis functions |
| Observation | Structured tool results, record counts, totals, warnings |
| Verification | Check period/data sufficiency and result consistency |
| Output | Grounded answer with method, trace, and warnings |

## Questions you should be able to answer

**Why Python and FastAPI?** Python provides accessible data-analysis/ML libraries; FastAPI validates API inputs and serves both the interface and backend through one process. Fewer services make the assignment easier to run.

**Why SQLite?** It is sufficient for a local single-user demo and needs no external database server. A SQLAlchemy data-access boundary makes future migration possible, but no migration or production readiness is claimed.

**How is money represented?** A user enters rupees, but values are converted to integer paise before storage/calculation. This avoids binary floating-point rounding in monetary totals.

**How does category suggestion work?** Description keywords map to categories. This is a rule-based suggestion, not a learned category classifier. The user can override it because keyword matching can be wrong.

**How does a comparison work?** The tool queries expenses for each requested period, sums amounts, groups by category, and explains changes. Income is excluded from expense totals. A current partial month and a previous complete month need an explicit comparison caveat.

**How are anomalies handled?** The implementation checks unusual spending using its documented statistical/ML method and returns evidence. A flagged expense is only a candidate for inspection. Sparse data weakens the evidence and should produce a warning.

**How is prediction different from actual spending?** Actual totals are recorded expenses. Forecasts are estimates from complete historical months, labelled with the method and data sufficiency. A range is an illustrative model-error range, not automatically a calibrated confidence interval.

**What prevents hallucinated financial numbers?** The response formatter uses structured tool outputs and does not call a free-form model to invent totals. Validation, tests, period checks, and traces help confirm that the figures correspond to stored data.

**What is the main limitation?** The language interpreter covers a finite set of intents and vocabulary. The application is single-user, local, and not a secure production financial service. Forecasts cannot anticipate major lifestyle changes or unrecorded expenses.

## Recommended live demonstration

First show the synthetic-data label. Add a small expense, show the totals change, correct its category if needed, and set a category budget. Ask a comparison question and expand the tool trace. Open Insights to explain one anomaly and the forecast's method/low-data caveat. Finish by showing the source modules and running the tests in a terminal.

Read the actual agent and analysis code before the viva. Do not describe a tool/model/algorithm as implemented merely because it appears in the original proposal; use the final report and code as the source of truth.
