# Viva guide — Spendwise Smart Expense Management Agent

## A one-minute explanation

“Spendwise is a Python-based, goal-directed expense-analysis agent. A user asks a supported question; the agent extracts the intent and month, chooses a read-only financial tool, executes it on that authenticated account's saved records, verifies the result, and returns an explanation with a visible trace. React provides the PWA interface, FastAPI exposes the APIs, and SQLAlchemy stores account data. Planning is deterministic, with statistical/ML anomaly review and forecasting—not a hosted conversational LLM.”

## What the assignment says

CIA-3.pdf, page 1, requires a software-based Python intelligent agent for a chosen real-world problem, functional decision-making/problem-solving, source, report, working screenshots and an accessible complete GitHub repository. It is worth 10 marks and due 7 December 2026. There is no per-feature mark allocation and no mandatory LLM/framework in the PDF. The pasted Next.js/LangGraph/Gemini/Firebase stack is a separate proposal, not the teacher's stated rubric. Do not claim a predicted mark or guaranteed acceptance.

## Why it is more than a CRUD tracker

A tracker stores records. This agent changes its action according to the goal: comparison selects `compare_months`, a budget request selects `check_budget_status`, forecasting selects `forecast_monthly_spending`, and monthly income/expenses select `calculate_monthly_summary`. The environment is the account's records and question; perception is request parsing; planning is tool selection; actions are tool calls; observations are results; verification checks their consistency; output is the grounded answer. The finite rule-based design does not understand arbitrary language or make autonomous bank transfers.

## Questions to prepare

| Viva question | Honest answer |
| --- | --- |
| Which APIs are used? | Internal FastAPI JSON routes for sync, agent, transactions, budgets, analysis and recovery. External Manus identity API for sign-in. No current hosted LLM or bank/payment API. |
| Is this LangGraph? | No. `app/agent/graph.py` is a custom typed deterministic Python workflow, not the LangGraph library. |
| Where is the AI? | Goal-directed interpretation/tool selection and verification in `app/agent/`, with NumPy/scikit-learn anomaly screening and historical regression in analytics. Category suggestion is a keyword rule. |
| Does it use my phone GPU? | No. The PWA is not running an on-device LLM. Server analysis needs a connection; offline dashboards use cached records. |
| Why integer paise? | Exact monetary storage/calculation avoids binary floating-point drift. Expense and income types are summed separately. |
| What does net balance mean? | Income minus expenses for the selected month. It is not a bank balance, opening cash, wealth or a debt calculation. |
| Where are records stored? | Account-scoped managed MySQL-compatible server storage, plus each device's IndexedDB snapshot/outbox. Isolated tests and fallback development use SQLite. The native app's database is separate. |
| Can it hallucinate totals? | Answers format structured tool outputs; no free-form LLM invents figures. Verification checks periods/numeric/arithmetic constraints. Missing records can still make the real-world picture incomplete. |
| How are unusual expenses found? | Robust median/MAD amount evidence, combined with IsolationForest when history is sufficient. Sparse-history warnings apply; flags do not prove fraud. |
| How is prediction calculated? | Calendar-aware regression over complete observed months, with at least three complete months. The range is historical residual spread, not a calibrated confidence interval. |
| How does offline sync avoid duplicates? | Stable operation IDs, account-scoped receipts, revisions and tombstones. Conflicts are shown, not silently overwritten. |
| What is not finished for submission? | Academic identity fields, confirmed accessible GitHub link and the student's own viva preparation. Physical installation and published redeploy also remain unverified. |

## Recommended live demonstration

Start with **Overview → Load sample workspace → confirm** in a disposable demonstration account. Explain that samples affect that account's normal totals until cleared. For the clean November 2026 sample, income is ₹65,000, expenses ₹28,469, recorded net flow ₹36,531, and the ₹36,000 overall budget has ₹7,531 remaining. These are fictional data, not personal claims.

Ask about earnings and net flow, then a budget or month comparison, and expand the tool trace to show that the tool selection changes. Explain current-month versus complete-month caveats. Open Insights and distinguish forecast estimates from recorded expenses. Show the source modules, tests and current report. Do not add a personal expense to a real account merely for a demonstration.

The latest recorded suites pass 81 backend and 19 frontend tests. Read the implementation before your viva. A functioning UI, a rule-based agent label or this script does not itself establish your understanding or guarantee the teacher's grade.
