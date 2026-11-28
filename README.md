# Spendwise — Smart Expense Management Agent

A Python-first expense application for **BTAM531 Artificial Intelligence, CIA-3**. It combines a responsive dashboard with an explainable, tool-using agent that answers supported natural-language financial questions using stored transactions—not fabricated numbers.

## What it does

Record expenses/income, correct suggested categories, import CSVs, set monthly overall/category budgets, compare spending, inspect unusual transactions, estimate next-month spending, and ask the agent questions. Answers include the resolved intent, selected tools, verification status, and warnings. The core demo needs no paid model API, bank connection, or internet connection after installing dependencies.

The interface's clean operations-board treatment is adapted from the user-selected [construction-management dashboard reference](https://dribbble.com/shots/27929051-Construction-Management-App-UI-UX): navy navigation, bright workspace panels, blue chart marks, and orange progress/status accents. Spendwise retains its real finance features; construction workflows are not represented as app functionality. See `docs/design-reference.md`.

**This is a single-user local demonstration, not a production financial service.** It has no login or user-isolation layer. Do not expose it publicly with real financial data. Use synthetic data in shared Preview or screenshots. Suggestions are informational; forecasts are estimates, not financial guarantees.

## Quick start

Python 3.12 is recommended. From the project root:

```bash
python -m venv .venv
# Linux/macOS
source .venv/bin/activate
# Windows PowerShell instead:
# .venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python run.py
```

Open `http://localhost:3000`. Alternatively:

```bash
python -m uvicorn app.main:app --host 127.0.0.1 --port 3000
```

To use another port, set the `PORT` environment variable before `python run.py`. SQLite files are created in the local `data/` directory. `DATABASE_URL` can be configured; `.env.example` shows the default. For the Uvicorn command use `--env-file .env` if you copy that example to `.env`.

The first database initialization loads synthetic demo transactions and budgets. Demo records are explicitly labelled; the interface offers clear/reset actions. Clearing demo data should not make it reappear at the next startup. Reset restores only synthetic data and preserves user-entered records.

## Using the application

Use **Dashboard** for an overview, **Transactions** to add/edit/filter/import records, **Budgets** to manage monthly limits, **AI Assistant** to ask supported questions, and **Insights** for anomaly/forecast results. The selected month controls the period of analysis; relative phrases in an assistant question are interpreted within the supported period rules.

Suggested demonstration questions:

```text
How much did I spend this month?
Which category consumes most of my money?
Compare my spending with last month.
Why has food spending increased?
Am I within my budget?
Find unusual transactions.
Predict my expenses for next month.
Suggest ways to save money.
```

Try a query, expand the trace, and show how the agent selects tools, reads stored records, and verifies their results. Unsupported/ambiguous queries should produce a capability hint or clarification rather than an invented answer.

## CSV import

Download the sample from the Transactions page or use `app/static/sample.csv`. The accepted columns are:

```csv
description,amount,transaction_date,transaction_type,category
Lunch,150.00,2026-11-20,expense,Food
```

`description`, `amount`, and `transaction_date` are required. Type defaults to `expense`; blank category uses a keyword suggestion. Dates use ISO `YYYY-MM-DD`; INR amounts must be positive with at most two decimal places. Valid rows are imported; invalid rows are listed by row number. Do not re-import the same file unless you intend to add its records again. CSV upload limits are documented in `docs/api-contract.md`.

## Architecture and agent design

FastAPI serves the API and local Jinja/CSS/JavaScript interface. SQLAlchemy stores transactions, budgets, and agent-run metadata in SQLite. Monetary calculations use integer paise internally. An explicit workflow state machine performs **understand → plan → execute → verify → respond**. Tool functions query real stored data and return structured results. The interpreter is deterministic, not a generative LLM, and supports a defined vocabulary. It is transparent, inexpensive, and straightforward to explain in a viva; broad conversational understanding is a limitation.

Forecasts use complete historical months, not a silently extrapolated incomplete current month. Anomalies are candidates for user inspection—not proof of fraud. No tool makes a bank transfer or mutates transactions through a chat instruction.

Read [architecture](docs/architecture.md), [API contract](docs/api-contract.md), and the [viva guide](docs/viva-guide.md) for more detail. Implementation-specific methods and test evidence are recorded in the report and test documentation.

## Tests

```bash
python -m pytest -q
python -m compileall -q app run.py
```

The tests use isolated temporary data so they must not change the local demo database. The final delivered test results are in `docs/test-results.md`.

## Submission files

The repository contains Python source, `requirements.txt`, local run instructions, architecture/API documentation, an agent-workflow/viva explanation, tests, a project report, and working-application screenshots. The assignment brief also requires an **accessible GitHub repository link**. A managed project checkpoint is not a GitHub link. Connect the project to your GitHub account using Manus's repository connection flow, then ensure your assessor can access the resulting repository. Do not submit a made-up or inaccessible link.

If manually uploading the downloaded source to GitHub, include source/tests/docs and exclude `.venv`, `.env`, caches, and local database files. Populate your own name, register number, department, and repository URL in the report before submission. Assignment deadline in the supplied brief: **7 December 2026**.

## Deployment limitation

The Dockerfile is a reproducible application build, not a persistence or security solution. A container's local SQLite data can be ephemeral. For local Docker use, mount `/app/data` to durable storage. Before any public/real-data deployment, add authentication, per-user authorization, a durable database, backups, and proper secret management. This first version is intentionally intended for a local, single-user college demonstration.
