# Smart Expense Management Agent
## CIA-3 Project Report

**Course:** BTAM531 – Artificial Intelligence  
**Assessment:** Practical / Software Development Assignment  
**Application:** Spendwise  
**Student name:** ______________________________  
**Register number:** ___________________________  
**Department / section:** _______________________  
**GitHub repository:** To be filled after authorized repository connection  
**Report prepared:** 28 November 2026  
**Assignment deadline:** 7 December 2026

---

## Abstract

Spendwise is a Python-based intelligent expense-management agent designed to help a user understand recorded spending, manage budgets, identify unusual transactions, and estimate future expenses. The application combines a financial dashboard, transaction/budget workflows, and an explainable natural-language analysis interface. A typed workflow state machine interprets a supported question, plans a registered analysis tool, executes it against SQLite records, verifies the result, and composes a grounded answer with a visible trace.

The implementation deliberately uses a deterministic interpreter instead of a paid external language-model API. Financial aggregates come from stored records, category suggestions use transparent keyword rules, anomaly screening combines IsolationForest candidates with robust statistical evidence, and forecasts use calendar-aware linear regression on complete historical months. The final automated suite passed 29 tests. The project is intended for a single-user local college demonstration, not a production financial service.

## 1. Problem statement and objectives

Recording expenses alone does not explain why spending changed, whether a category is approaching its budget, or which transaction merits review. A useful expense tool should turn records into understandable, actionable observations without inventing financial facts.

The project objectives are to maintain validated expense/income records; calculate monthly totals and category breakdowns; manage overall/category budgets; answer supported natural-language questions by selecting executable tools; show how an answer was reached; flag candidate unusual expenses with evidence; and provide clearly qualified forecasts and practical saving prompts. The assignment requires a working software-based Python AI agent, source code, report, working-application screenshots, and an accessible GitHub repository link.

## 2. Implemented technology stack

| Layer | Implemented technology | Responsibility |
|---|---|---|
| Application server | Python 3.12, FastAPI, Uvicorn | HTTP API, page serving, startup |
| Validation | Pydantic | Amount, date, category, period, and request validation |
| Persistence | SQLAlchemy, SQLite | Transaction, budget, and agent-run storage |
| Agent orchestration | Typed Python state machine | Understand, plan, execute, verify, respond |
| Statistical analysis | NumPy | Aggregation support, robust statistics, linear regression |
| Anomaly screening | scikit-learn IsolationForest | Candidate screening when sufficient data exists |
| Interface | Jinja2, CSS, vanilla JavaScript | Responsive dashboard and interactive workflows |
| Charts | Local SVG/CSS | Data-driven trends, category mix, budget progress |
| Testing | pytest, FastAPI TestClient/httpx | Isolated API, analysis, and agent checks |

The project does **not** use Next.js, Firebase, a remote generative LLM, Pandas, or LangGraph. The approved architecture allowed an explicit typed state-machine implementation. Using one Python server keeps the project simple to run and explain; the code separates concerns into agent, tools, services, API, models, and schema modules.

## 3. System architecture

The browser fetches relative JSON endpoints from FastAPI. FastAPI validates input and invokes service/tool functions. SQLAlchemy reads and writes the local SQLite database. The same server renders the Jinja page shell and serves static CSS/JavaScript; no separate frontend service is required.

```text
Browser UI
  Dashboard / Transactions / Budgets / Assistant / Insights
        |
        | HTTP + JSON
        v
FastAPI + Pydantic validation
        |
        +-- Transaction and budget APIs
        |
        +-- Typed agent workflow
             understand -> plan -> execute -> verify -> respond
                         |
                         v
                Registered financial tools
                         |
                         v
             SQLAlchemy -> SQLite records
```

The agent uses read-only analysis tools. It cannot make bank transfers, connect to financial accounts, or delete records through a chat command. Ordinary transaction/budget mutations happen through validated UI/API workflows with UI confirmation for destructive actions.

## 4. Database design and correctness

`Transaction` stores the description, positive integer amount in paise, expense/income type, category, date, merchant, notes, category source, timestamps, and an `is_demo` marker. `Budget` stores the period, overall/category name, limit in paise, timestamps, and demo marker, with a unique period/category constraint. `AgentRun` records the query, intent, selected tools, concise response summary, and timestamp. `AppMeta` stores a persistent initialization marker.

Money enters the API as INR rupees and is converted to integer paise. Totals sum integer values rather than binary floating-point currency values. Expense totals filter out income records. Monthly date bounds are calculated explicitly, and invalid/future transaction dates are rejected. Empty periods return empty results/zero recorded totals instead of fictional purchases.

Synthetic data is seeded only at first database initialization. It covers six previous complete months plus available current-month dates, and every synthetic record is labelled. Clear/reset operations affect only demo rows and preserve user-entered transactions and budgets. A persistent marker prevents cleared demo data from reappearing after restart.

## 5. Intelligent-agent design

### 5.1 Perception and interpretation

The agent receives a question and selected reporting period. `understand.py` normalizes text, recognizes supported intents, and resolves supported month/category entities. Month names and explicit years are supported; unsupported ranges and ambiguous cross-year comparisons request clarification rather than silently guessing.

This is a classical deterministic/rule-based agent interpreter, not unrestricted conversational intelligence. Its finite supported vocabulary is made clear in the interface and viva documentation.

### 5.2 Planning and actions

`planner.py` maps the goal to a registered tool with validated arguments. The tool registry includes monthly summary, category spending, month comparison, budget status, anomaly review, forecasting, and saving recommendations. Tools execute database-backed calculations and return structured observations.

For example, “Why has food spending increased?” selects the comparison tool with a Food filter. The comparison tool calculates category totals and changes; the answer reports whether spending actually increased rather than assuming that the user's premise is true.

### 5.3 Verification and response

`verifier.py` checks tool periods, expense-only aggregation, source-record validity, result consistency, and data sufficiency according to the implemented checks. `response.py` formats the structured output as a concise answer. The UI exposes the resolved intent, selected tools, workflow steps, verification status, and warnings.

A verified calculation is not a guarantee that all real-world expenses were recorded or that a forecast will be accurate. Verification applies to the available stored data and implemented invariants.

### 5.4 Live demonstration example

A real query through the working interface asked: **“How much did I spend this month?”** The agent resolved `monthly_summary`, selected `calculate_monthly_summary`, and returned November 2026 recorded expenses **₹28,469.00** and income **₹65,000.00**, keeping them as separate totals. The expanded trace showed understand, plan, execute, verify, and respond. These figures came from explicitly synthetic demonstration records, not a real person's finances.

## 6. Analysis methods

### Category suggestion and budget monitoring

Keyword rules suggest a category from a transaction description. Suggestions can be corrected by the user; this is not a trained classification model. Budget utilization is expense total divided by the applicable limit. A utilization of at least 80% is a warning; 100% or above is marked exceeded. Remaining budget may be negative. Recommendations reference actual spending and the correct budget-utilization denominator.

### Month comparisons

The comparison tool sums expenses for each period and ranks category changes by absolute difference. When the selected current month is incomplete, the answer notes that a month-to-date versus prior-full-month comparison can be misleading. Percentage change is unavailable when the previous month's expense total is zero.

### Unusual-transaction detection

When at least 30 expense records are available, IsolationForest screens log-transformed expense amounts. A candidate must also pass a conservative high-amount evidence gate based on category peers' median, median absolute deviation (MAD), and a robust scale with safeguards. Sparse histories use a labelled conservative robust-rule fallback rather than pretending a model has been trained reliably.

A flag is a review prompt, not proof of fraud. The synthetic default records did not produce flags in the selected month; an automated test introduced an exceptional restaurant bill and verified that it was flagged with median-based evidence.

### Forecasting

Forecasting requires at least three observed complete expense months. It excludes the incomplete current month and does not fabricate zero observations for missing months. Linear regression uses calendar-month indices, so missing months retain their real spacing and the estimate targets the requested next month. Predictions are non-negative and capped relative to history to restrain extreme extrapolation.

The displayed range is historical residual spread, **not a calibrated confidence interval**. In the captured synthetic demo, December 2026 spending was estimated at **₹28,239.19**, using six complete historical months. An estimate cannot account for new life events or unrecorded expenses.

## 7. Implemented application features

The dashboard presents monthly expenses, income, net balance, remaining overall budget, category mix, monthly trend, budget progress, recent transactions, and an assistant entry point. Transaction management includes add/edit/delete, search/type/category filters, pagination, editable category suggestions, and CSV import. Budget management supports monthly overall/category upserts and progress/status displays. Insights exposes anomaly methods/evidence and forecast history/limitations.

CSV imports are limited to 1 MiB and 5,000 data rows. Required headers and values are validated. Strict quoting rejects malformed rows with row-level feedback; valid rows can still import. The browser delegates authoritative parsing to the backend rather than using a permissive competing parser. Imports are additive, not deduplicated, so users must avoid repeatedly importing the same file unintentionally.

## 8. Testing and validation

| Area | Evidence |
|---|---|
| Transaction correctness | CRUD, paise storage, filters, money/date/category validation |
| Budgets and totals | Upsert, actual spending, income exclusion |
| Agent behavior | Tool selection, grounded answers, category/month parsing, clarification |
| Verification | Arithmetic and category-percentage checks |
| Analysis | Sparse forecast, current-month exclusion, calendar-gap/target regression, anomaly evidence |
| CSV | Good/bad rows, headers, size/row caps, malformed and unclosed quotes |
| Demo lifecycle | Clear/reset/restart preserves user records and avoids accidental reseeding |
| Application shell | Five page routes, escaped text, safe unexpected error response |

The final recorded run of `pytest -q` returned **29 passed** with one upstream Starlette/AnyIO deprecation warning. Python compilation, dependency consistency, and JavaScript syntax checks passed. Live HTTP checks exercised all seven suggested assistant intents; the managed app returned healthy readiness and a correct route manifest. A separate read-only review identified the malformed-quote issue, which was corrected and regression-tested.

This evidence is not a complete security audit or exhaustive browser end-to-end suite. The host language server's active interpreter reported unresolved Python imports; execution was validated through the project virtual environment, tests, compilation, and dependency checks. Detailed evidence is in `docs/test-results.md`.

## 9. Working-application screenshots

The screenshots below are genuine captures of the running application with labelled synthetic data. The repository's `docs/screenshots/` folder contains additional transaction and budget screens.

### Dashboard

![Running Spendwise dashboard with synthetic records](screenshots/01-dashboard.png)

### Explainable agent answer

![Real assistant question with expanded tool execution trace](screenshots/05-assistant-trace.webp)

### Qualified forecast and anomaly review

![Working insights screen showing forecast method and limitations](screenshots/04-insights.png)

## 10. Setup and demonstration

Create a Python virtual environment, install the pinned `requirements.txt`, and run `python run.py`. Open `http://localhost:3000`. The `README.md` includes Windows/Linux activation instructions, CSV format, supported questions, tests, and local storage configuration.

For the viva, explain the agent loop first; show the synthetic label; add a transaction and observe totals change; set a budget; ask a supported analysis question and expand the trace; explain anomaly evidence/forecast uncertainty; and show the tests/source modules. No paid model key is required after dependencies are installed.

## 11. Limitations and future scope

The current version is single-user and has no authentication or per-user authorization. It must not be publicly exposed with real financial records. SQLite is appropriate for the local demo, but a hosted container's local storage can be ephemeral. Before real-data deployment, add authenticated accounts, durable storage/backups, authorization, stronger operational security, and input/usage limits.

Natural-language coverage is limited to defined intents and entities. Forecasts are simple historical estimates, anomaly screening can miss or misclassify items, and records may be incomplete. Future work could add a validated optional LLM tool planner, a learned category classifier, improved forecast evaluation, durable multi-user storage, and deduplicated CSV import. These are proposed extensions, not claims about the delivered implementation.

## 12. Conclusion and submission status

Spendwise demonstrates a functional Python software agent with interpretable goal recognition, tool selection, database-backed action, result verification, and grounded responses. It also provides a usable financial dashboard, validated record workflows, budget analysis, qualified ML/statistical outputs, and automated test evidence.

The submission package includes source, requirements, run instructions, architecture/API/agent documentation, viva guide, tests, this report, and working-app screenshots. **The GitHub repository link remains a separate owner-confirmed connection step and must be completed before submission.** Fill in the student details and accessible repository URL on the first page; do not claim that a Manus checkpoint is a GitHub repository.
