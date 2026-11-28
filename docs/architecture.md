# Smart Expense Management Agent
## Architecture and implementation plan

**Course:** BTAM531 – Artificial Intelligence  
**Assessment:** CIA-3 practical/software development assignment  
**Deadline in brief:** 7 December 2026  
**Project:** A local-first, Python-based expense dashboard with an explainable tool-using AI agent.

## 1. Project objective

Build a functional application that helps a user record expenses, understand spending, monitor monthly budgets, find unusual transactions, estimate upcoming spending, and receive practical saving suggestions. The application must demonstrate an actual goal-directed agent: it interprets a request, selects and runs analysis tools on the stored records, checks the results, and explains its answer with supporting figures.

The project prioritizes a dependable live demo, transparent reasoning, and ease of explanation in the viva over a large production stack. It will not connect to banks, move money, or present recommendations as guaranteed financial advice.

## 2. Proposed architecture

```text
┌────────────────────────────────────────────┐
│ Browser UI                                 │
│ Dashboard · Transactions · Budgets · Agent │
│ HTML templates · CSS · lightweight JS      │
└──────────────────────┬─────────────────────┘
                       │ HTTP / JSON
┌──────────────────────▼─────────────────────┐
│ FastAPI application                        │
│ Page routes · validated API · error handling│
├────────────────────────────────────────────┤
│ AI-agent workflow                          │
│ Understand → Plan → Select tools → Execute │
│ → Verify data → Explain answer             │
├────────────────────────────────────────────┤
│ Financial analysis tools                   │
│ Totals · categories · budgets · anomalies  │
│ forecast · comparison · saving suggestions │
├────────────────────────────────────────────┤
│ SQLAlchemy data-access layer               │
└──────────────────────┬─────────────────────┘
                       │
                 SQLite database
```

### Key design choices

- **Backend:** Python 3.12 and FastAPI. FastAPI serves both the JSON API and the web interface, keeping local setup to one application process.
- **UI:** Jinja templates, responsive CSS, and small vanilla-JavaScript modules. This avoids an unnecessary separate frontend build and makes the project easier to run and explain.
- **Database:** SQLite through SQLAlchemy, appropriate for a single-user college demonstration. The database path is configurable so another database can be used later.
- **Agent (delivered):** A typed Python state machine, without LangGraph or a remote LLM. A deterministic natural-language intent/entity parser selects registered read-only tools; tools query/analyze SQLite records. The answer shows the tools used, figures, verification status, and warnings.
- **Analysis (delivered):** NumPy and scikit-learn for the implemented statistical aggregation, IsolationForest candidate screening, robust evidence checks, and calendar-aware linear regression. Labeled fallbacks/data-sufficiency warnings are used where history is limited; estimates are not presented as facts.
- **Currency:** INR (₹) in the demo, stored as integer paise to avoid floating-point money errors. Currency formatting is centralized.
- **Model/API costs:** The core demo is offline and has no required external model key. It can later accept an optional LLM provider, but the project should remain functional without one.

### User-selected visual reference

The interface was restyled from the original dark treatment toward a clean operations dashboard inspired by the supplied [Construction Management App UI/UX reference](https://dribbble.com/shots/27929051-Construction-Management-App-UI-UX). The adapted financial workspace uses a light canvas, deep navy navigation, blue charts, and warm orange progress/status accents. The reference page described progress charts, schedules, and project insights, but its embedded screenshot did not render in the available browser. This is an adaptation of its described visual language, not a pixel-identical recreation. See `design-reference.md`.

## 3. Agent behavior and workflow

The assistant is a tool-using financial analysis agent, not a free-form chatbot. It must ground answers in the user's stored transactions and clearly say when there is insufficient data.

1. **Understand:** Normalize the request; recognize intents such as monthly total, category breakdown, month comparison, budget status, unusual transactions, forecast, and saving suggestions. Extract supported month/category filters. Ask a short clarification or return a helpful capability hint for unsupported or ambiguous requests.
2. **Plan:** Map the detected goal to one or more registered tools. For example, “Why did I spend more this month?” selects monthly comparison and category analysis; “Can I still spend on food?” selects food-category budget status.
3. **Execute:** Run the selected tools using the application's database session and validated arguments. A tool may not invent data or take an external financial action.
4. **Verify:** Check that the results correspond to the requested period, use expense rather than income totals where appropriate, and have a valid data basis. Surface a low-data warning for forecasts or anomaly analysis where needed.
5. **Respond:** Give a concise answer based on the tool outputs, include the period and relevant figures, state when the result is an estimate, and return a trace of the tools used. Store a minimal agent-run record for demonstration/debugging.

### Initial tool registry

- `get_transactions(period, category, type)`
- `calculate_monthly_summary(period)`
- `analyze_category_spending(period)`
- `compare_months(current_period, previous_period)`
- `check_budget_status(period, category)`
- `detect_unusual_transactions(period)`
- `forecast_monthly_spending(category, horizon)`
- `generate_saving_recommendations(period)`

### Example agent query

**User:** “Why am I spending more this month?”  
**Plan:** Compare current month with previous month, then rank category changes.  
**Tools:** `compare_months`, `analyze_category_spending`.  
**Answer:** Report the actual increase/decrease, identify the largest contributing categories, state the compared periods, and show a low-data note if the previous period has too few records. No unexplained invented figures.

## 4. Scope and screens

### Required demo features

- Dashboard with current-month spending, income, remaining budget, category mix, trend, budget progress, and recent transactions.
- Add, edit, delete, filter, and search transaction records.
- Suggested category assignment based on description keywords, editable by the user.
- Monthly budgets by category and overall budget status.
- CSV import with column validation and row-level error feedback.
- AI assistant panel for the supported natural-language questions.
- Anomaly detection, month comparison, spending forecast, and saving suggestions.
- Clearly labelled synthetic demo data so screenshots are populated without misrepresenting sample records as real spending.

### Explicitly out of scope for the first version

- Bank connections, payment transfers, financial-account credentials, multi-user authentication, mobile-native apps, paid AI APIs, and production financial advice.
- PostgreSQL/Firebase and a separate Next.js service. The module boundaries will allow future replacement, but these features are not needed for the assignment demonstration.

## 5. Data model

### `transactions`

- `id` (integer primary key)
- `description` (required text)
- `amount_paise` (positive integer)
- `transaction_type` (`expense` or `income`)
- `category` (required normalized category)
- `transaction_date` (date)
- `merchant` (optional text)
- `notes` (optional text)
- `category_source` (`user`, `suggested`, or `demo`)
- `created_at`, `updated_at` (timestamps)

### `budgets`

- `id` (integer primary key)
- `period` (`YYYY-MM`)
- `category` (category or `Overall`)
- `limit_paise` (positive integer)
- `created_at`, `updated_at` (timestamps)
- Unique constraint on `(period, category)`.

### `agent_runs`

- `id` (integer primary key)
- `query` (user's question)
- `intent` (resolved goal)
- `selected_tools` (JSON list)
- `response_summary` (brief result; avoid storing unnecessary sensitive details)
- `created_at` (timestamp)

Seed/demo records are synthetic and tagged as demo data. The UI will identify them, and reset/clear behavior will be explicit.

## 6. API and page outline

### Pages

- `GET /` — dashboard
- `GET /transactions` — transaction manager
- `GET /budgets` — budget manager
- `GET /assistant` — agent workspace (or an assistant panel on the dashboard)

### API endpoints

- `GET /api/dashboard?period=YYYY-MM` — KPI, trend, categories, budget progress, recent transactions
- `GET /api/transactions` — list/filter/search/paginate
- `POST /api/transactions` — create a validated transaction
- `PUT /api/transactions/{id}` — update a transaction
- `DELETE /api/transactions/{id}` — delete after UI confirmation
- `POST /api/transactions/import` — validate and import CSV rows with a per-row report
- `GET /api/budgets?period=YYYY-MM` — list budgets with current usage
- `POST /api/budgets` — create/update a category or overall budget
- `DELETE /api/budgets/{id}` — delete a budget after UI confirmation
- `POST /api/agent/query` — interpret a natural-language question, execute tools, and return answer plus tool trace
- `GET /api/analysis/anomalies?period=YYYY-MM` — unusual transaction candidates with method/explanation
- `GET /api/analysis/forecast?category=...` — future-spend estimate and data-sufficiency note
- `GET /api/health` — readiness check

Every amount/date/category input is validated; errors are returned in a readable, structured form. Destructive actions require a UI confirmation.

## 7. Proposed repository structure

```text
smart-expense-agent/
├── app/
│   ├── main.py                    # FastAPI app, routes and startup
│   ├── config.py                  # environment-driven settings and DB path
│   ├── database.py                # SQLAlchemy engine/session/base
│   ├── models/                    # Transaction, Budget, AgentRun
│   ├── schemas/                   # Pydantic request/response models
│   ├── api/                       # dashboard, transactions, budgets, agent
│   ├── agent/
│   │   ├── state.py               # typed workflow state
│   │   ├── understand.py          # intent and entity parsing
│   │   ├── planner.py             # tool selection/arguments
│   │   ├── graph.py               # workflow orchestration
│   │   ├── verifier.py            # result/data checks
│   │   └── response.py            # grounded response composition
│   ├── tools/                     # callable financial analysis tools
│   ├── services/                  # analysis, categorization, CSV import
│   ├── templates/                 # Jinja page templates
│   └── static/                    # CSS, JS, icons
├── tests/                         # agent, API, model and analysis tests
├── data/                          # local SQLite database (gitignored)
├── docs/
│   ├── architecture.md
│   ├── agent-workflow.md
│   ├── viva-guide.md
│   └── screenshots/
├── .env.example
├── .gitignore
├── README.md
├── requirements.txt
└── run.py
```

## 8. Development plan

### Stage 1 — Foundation and architecture

Set up the repository, configuration, database models, SQLite initialization, FastAPI app, navigation/layout, sample-data seeding option, and project documentation skeleton. Keep demo data explicitly synthetic.

### Stage 2 — Expense and budget workflows

Implement transaction CRUD, input validation, category suggestions, CSV import, monthly budgets, and dashboard APIs/UI. Check money handling, period boundaries, and empty states.

### Stage 3 — Agent workflow

Implement request understanding, supported entity extraction, tool registry, planner, execution, verification, grounded response, and tool-use trace. Support multi-tool questions and clear responses for unsupported/ambiguous requests.

### Stage 4 — Intelligent analysis

Implement category comparisons, budget alerts, anomaly detection, historical forecasting, and personalized savings rules. Include data-sufficiency checks and label estimates versus actuals.

### Stage 5 — Integration and submission pack

Run the project locally, resolve issues, add automated tests, prepare a clear README and viva guide, capture genuine screenshots of the working app, write the project report, and make the repository GitHub-ready. Connect/push to GitHub only through an authorized account/repository; no repository URL can be claimed until that operation succeeds.

## 9. Demonstration and viva points

The demo should show (1) adding a transaction, (2) observing the dashboard update, (3) setting a budget and seeing its progress, (4) asking a natural-language question, (5) showing the selected tool trace, (6) explaining how an anomaly/forecast is computed and where it is uncertain, and (7) importing a CSV or correcting a suggested category.

The viva explanation can follow the standard agent loop: **perceive request → select goal and tools → act on the database → observe tool outputs → verify → respond**. The main distinction from a basic expense tracker/chatbot is that answers are generated from selected executable analysis tools and the user's stored transaction records.

## 10. Main risks and mitigations

- **Insufficient history:** Use synthetic demo data; show a clear low-data message and avoid presenting weak forecasts as facts.
- **Misunderstood queries:** Limit the supported intents, expose the selected intent/tools, and request clarification instead of guessing.
- **Money/date mistakes:** Store paise as integers, validate periods and dates, and test month boundaries.
- **Overbuilt stack:** Keep one Python server and local SQLite for the first version; defer authentication, paid APIs, and external data services.
- **Sample-data confusion:** Mark synthetic records in both the UI and stored data, and provide an explicit reset/clear operation.
- **GitHub/submission access:** Keep the repo free of secrets and local database files; create or connect an accessible remote only when authorized and available.
