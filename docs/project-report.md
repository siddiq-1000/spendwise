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

## Abstract

Spendwise is a Python-based expense-management application that helps a single user review spending, manage budgets, identify unusual transactions, and estimate upcoming expenses. It combines a responsive dashboard with an explainable natural-language analysis agent. The agent interprets supported questions, plans and runs database-backed tools, checks their outputs, and responds with the result and a visible execution trace.

The application uses a deterministic interpreter rather than a paid external language model. Financial totals come from stored SQLite records, descriptions receive transparent keyword-based category suggestions, candidate anomalies combine IsolationForest screening with robust statistical evidence, and forecasts use calendar-aware linear regression on complete observed months. The final automated suite passed 29 tests. This is a local college demonstration, not a production financial service.

## 1. Problem statement and objectives

An expense register shows what was entered but does not explain how monthly spending changed, whether a budget is approaching its limit, or which transaction deserves review. Spendwise turns stored records into understandable, qualified observations without inventing financial figures.

The objectives were to support validated expense/income records; monthly and category totals; overall/category budget monitoring; supported natural-language questions that select executable analysis tools; visible evidence of the agent's actions; anomaly-review prompts; and clearly labelled estimates and saving suggestions. The CIA-3 brief also requires Python source code, a report, screenshots of the working software, and an accessible GitHub repository link.

## 2. Implemented technology

| Layer | Technology | Responsibility |
|---|---|---|
| Server | Python 3.12, FastAPI, Uvicorn | API, page routes, startup |
| Validation | Pydantic | Transaction, budget, period, and import inputs |
| Storage | SQLAlchemy, SQLite | Local records and agent-run metadata |
| Agent | Typed Python state machine | Understand, plan, execute, verify, respond |
| Analysis | NumPy, scikit-learn | Robust statistics, IsolationForest, regression |
| User interface | Jinja2, CSS, vanilla JavaScript | Responsive pages and client interactions |
| Charts | Local SVG/CSS | Trends, category mix, budget progress |
| Tests | pytest, FastAPI TestClient/httpx | Isolated API/agent/analysis validation |

No Next.js, Firebase, LangGraph, Pandas, or external generative model API is required by the delivered core. A single Python server keeps setup simple; source code is separated into `app/agent`, `app/tools`, `app/services`, `app/api`, `app/models`, `app/schemas`, `app/templates`, and `app/static`.

## 3. System architecture

The browser fetches relative JSON endpoints from FastAPI. Pydantic validates inputs. The route layer calls domain services and registered tools. SQLAlchemy queries and updates the local SQLite database. FastAPI serves the page shell and static assets on the same process.

```text
Browser UI: Dashboard · Transactions · Budgets · Assistant · Insights
                                  │ HTTP/JSON
                                  ▼
                  FastAPI + Pydantic validation
                     │                       │
          Transaction/budget APIs     Typed agent workflow
                                               │
                     understand → plan → execute → verify → respond
                                               │
                                    Registered finance tools
                                               │
                              SQLAlchemy → SQLite records
```

The agent has read-only analysis tools. It does not connect to banks, handle financial-account credentials, transfer money, or mutate transactions through chat. Transaction and budget edits use the regular validated UI/API flows, with confirmation before destructive actions.

## 4. Data model and correctness

`Transaction` stores description, positive integer amount in paise, transaction type, category, date, merchant, notes, category source, timestamps, and a demo marker. `Budget` stores the month, overall/category name, limit in paise, timestamps, and demo marker, with a unique period/category constraint. `AgentRun` stores the question, resolved intent, selected tools, concise response summary, and timestamp. `AppMeta` stores the durable demo-initialization marker.

Amounts enter the API in INR rupees and are converted to paise before storage and arithmetic. Expense queries exclude income. Date bounds use calendar months. Invalid/future transaction dates and invalid amounts are rejected.

Synthetic demo records are seeded once, cover six previous complete months plus available dates in the current month, and are visibly labelled. Clear/reset operations affect only synthetic records and demo budgets. User-entered records are preserved, and cleared demo data does not reappear on restart.

## 5. Agent behavior

The **understand** step normalizes the question and extracts a supported intent, month, and category. Supported goals include monthly summary, category breakdown, month comparison, budget status, anomalies, forecasts, and saving suggestions. The interpreter uses a finite deterministic vocabulary; it is not unrestricted natural-language understanding. Ambiguous cross-year comparisons and unsupported date ranges receive a clarification instead of a guessed interpretation.

The **plan** step maps an understood goal to one or more registered tools with validated arguments. The **execute** step runs those tools against the SQLite session. The **verify** step checks periods, expense-only aggregation, record validity, result consistency, and data sufficiency. The **respond** step composes an answer from the structured results and returns the intent, selected tools, trace, and warnings.

For example, the question “Why has food spending increased?” selects a category-filtered month comparison. The tool checks whether Food spending actually increased and reports the relevant periods and amounts. It does not accept the question's assumption as fact.

In a live assistant interaction, “How much did I spend this month?” resolved to `monthly_summary`, selected `calculate_monthly_summary`, and returned November 2026 expenses of **₹28,469.00** and income of **₹65,000.00** as separate totals. The expanded trace displayed the understand, plan, execute, verify, and respond steps. These amounts were from synthetic demo records, not personal financial data.

A “verified” result means the implemented consistency checks passed for the available records. It does not guarantee complete real-world expense capture or forecast accuracy.

## 6. Analysis methods

**Category suggestions and budgets.** Description keywords suggest an expense category. Users can correct the suggestion. Budget utilization is actual category/overall expense divided by the corresponding limit. At 80% the budget is in warning status; at 100% or higher it is exceeded. Saving prompts use the budget's utilization percentage, not the category's share of all spending.

**Month comparisons.** The comparison tool sums expenses by period and ranks category movements by absolute change. It notes when the current month is incomplete, because month-to-date spending is not directly comparable to a complete previous month. Percentage change is unavailable if the previous period has no recorded expenses.

**Unusual-transaction review.** With at least 30 expense records, IsolationForest screens log-transformed amounts. A candidate also needs conservative category-relative amount evidence based on median, median absolute deviation (MAD), and robust-scale safeguards. Sparse histories use a labelled conservative robust-rule fallback. A flag is only a review prompt, not proof of fraud.

**Forecast.** A forecast requires at least three observed complete expense months. The incomplete current month is excluded, and missing months retain their actual calendar spacing. Linear regression predicts the selected target month; estimates are non-negative and capped relative to history. The displayed range is historical residual spread, not a calibrated confidence interval. The synthetic demo estimated December 2026 spending at **₹28,239.19**, using six complete months. This estimate cannot anticipate new circumstances or unrecorded expenses.

## 7. Implemented features and design

The dashboard shows expenses, income, net balance, remaining overall budget, category mix, monthly trend, category budget progress, and recent transactions. The transaction page supports add/edit/delete, search, filters, pagination, editable category suggestions, and CSV import. Budget management supports monthly overall/category limits. The assistant displays answers and tool traces; Insights displays anomaly evidence and forecast history/caveats.

CSV import is limited to 1 MiB and 5,000 rows. Headers and row values are validated; malformed CSV quoting is rejected with row-level feedback while valid rows can still import. Parsing is authoritative on the backend. Imports are additive and do not deduplicate; avoid importing the same file twice unintentionally.

The visual treatment was updated from the earlier charcoal-and-mint style to a clean project-control dashboard inspired by the user-selected [Construction Management App UI/UX shot][1]. It uses a light workspace, deep navy navigation, blue chart marks, and warm orange progress/status accents. Construction-specific schedules and RFI tracking are not implemented Spendwise features. The public shot description was accessible, but its embedded image did not render in the available browser; the application adapts the described operations-dashboard language rather than claiming a pixel-identical recreation. The implementation notes are in `docs/design-reference.md`.

## 8. Tests and validation

The final recorded suite returned **29 passed** with one upstream Starlette/AnyIO deprecation warning. Coverage includes CRUD and paise handling, date/category/money validation, filters and suggestions, budget upserts, income exclusion, agent tool selection and grounded answers, intent/date clarification, verification arithmetic, insufficient-history behavior, current-month exclusion, calendar-gap forecast regression, anomaly evidence, malformed/unclosed CSV quotes, CSV caps, demo clear/reset/restart preservation, page rendering, escaping, and safe error responses.

Python compilation, dependency consistency, and JavaScript syntax checks passed. Live HTTP checks confirmed application/database health and the five-page route manifest. The seven suggested assistant intents were exercised against synthetic demo records. A separate read-only review identified and led to a correction of permissive CSV quoting; regression tests now cover the issue. Detailed observations are in `docs/test-results.md`.

This is not a complete security audit or exhaustive browser end-to-end suite. The host language server's active interpreter reported unresolved Python imports. Imports and runtime behavior were confirmed in the project virtual environment through compilation, tests, and dependency checks.

## 9. Working-application screenshots

The screenshots are genuine captures of the running updated application with clearly labelled synthetic records. Additional transaction, budget, and mobile views are in `docs/screenshots/`.

### Dashboard

![Spendwise financial operations dashboard](screenshots/01-dashboard.png)

### Assistant answer and tool trace

![Real assistant answer with the executed analysis tool and verification trace](screenshots/05-assistant-trace.webp)

### Forecast and exception report

![Forecast and unusual-transaction review with caveats](screenshots/04-insights.png)

## 10. Setup and viva demonstration

With Python 3.12, create a virtual environment, install `requirements.txt`, and run `python run.py`; then open `http://localhost:3000`. The complete run instructions and sample CSV format are in `README.md`.

For a viva demonstration: explain the perceive/plan/act/observe/verify/respond loop; show the synthetic-data label; add a transaction and observe the totals change; configure a budget; ask a supported question and expand the tool trace; explain anomaly evidence and forecast uncertainty; and finish with test results and source modules. No model API key is required.

## 11. Limitations and future work

Spendwise has no login or per-user authorization and must not be publicly exposed with real financial data. SQLite and container-local files are suitable for a local assignment demo, but may not provide durable hosted storage. A production service would need authentication, authorization, durable storage/backups, and operational security.

Language understanding covers a finite set of intents and entities. Forecasts use simple historical regression, anomaly screening can miss or flag items incorrectly, and user records may be incomplete. Possible later enhancements include a validated optional LLM tool planner, a trained category model, richer forecast evaluation, multi-user storage, and import deduplication. These are future proposals, not delivered features.

## 12. Conclusion and submission status

Spendwise demonstrates goal recognition, tool selection, database-backed analysis, result verification, and grounded responses in a working Python agent. The submission package includes source code, pinned dependencies, local run instructions, architecture/API/agent documentation, a viva guide, automated tests, this report, and genuine application screenshots.

The accessible GitHub repository URL remains a required final submission field; fill in student details and the URL after the owner-confirmed connection completes. A managed-project checkpoint is not a GitHub repository. The project has not been publicly deployed.

## References

The visual reference is the [Construction Management App UI/UX shot][1] on Dribbble.

[1]: https://dribbble.com/shots/27929051-Construction-Management-App-UI-UX "Construction Management App UI/UX on Dribbble"
