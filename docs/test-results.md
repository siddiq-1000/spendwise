# Validation evidence

**Validated:** 28 November 2026, Ubuntu sandbox, Python 3.12. Tests run against isolated temporary SQLite databases, not the live demo database.

## Automated checks

| Check | Observed result |
|---|---|
| `.venv/bin/pytest -q` | **29 passed**, 1 upstream Starlette/AnyIO deprecation warning; 3.42 seconds in the final recorded full run |
| `.venv/bin/python -m compileall -q app run.py tests` | Passed |
| `.venv/bin/pip check` | No broken requirements found |
| `node --check app/static/app.js` | Passed |
| `git diff --check` | Passed for tracked changes |

The suite covers transaction CRUD/filtering and exact paise storage, amount/date/category validation, category suggestions, budget upserts and usage, income exclusion from expenses, tool selection and grounded responses, month/category parsing, unsupported/cross-year clarification, verification arithmetic, current-month exclusion from forecasts, insufficient history, calendar gaps and actual target-month extrapolation, anomaly evidence, CSV validation/caps/strict malformed-quote handling, demo clear/reset/restart preservation, template escaping, five page routes, and safe unexpected errors.

## Live application checks

The managed Uvicorn process listened on port 3000. `/api/health` returned `status: ok`, `/api/health/database` is configured as a readiness probe, and `/manus-routes.json` returned the five implemented page routes. Live HTTP requests exercised all seven suggested assistant intents: monthly summary, comparison, category comparison, budgets, anomalies, forecast, and saving suggestions. Answers contained selected tools, verified results, and grounded amounts. A real browser assistant query was captured for the screenshots.

On the explicitly synthetic demo records, the selected November 2026 dashboard showed expenses ₹28,469, income ₹65,000, and remaining overall budget ₹7,531. After the calendar-spacing correction, the forecast endpoint estimated December 2026 spending at ₹28,239.19 with historical residual-spread range ₹28,153.49–₹28,324.89. These are software-demo outputs, not an analysis of a real person's spending.

## Independent read-only review

A separate read-only implementation review checked the approved requirements, backend/frontend wiring, tool workflow, data handling, and tests. It confirmed a permissive CSV quoting issue: `"Coffee"junk` was being imported as altered text. The importer now uses strict CSV parsing, reports malformed rows, and preserves valid rows; the frontend delegates authoritative parsing to the backend. Dedicated regression tests verify malformed and unclosed quotes. Parent integration review also corrected forecast month spacing/target selection and savings prompts' budget-percent denominator, with dedicated regression tests.

## Known limitations of the evidence

This is not an exhaustive browser end-to-end test suite or a security audit. Screenshots demonstrate rendered working pages and one real assistant interaction. The host language diagnostics were registered for Python/JavaScript/HTML/CSS, but its active interpreter reported unresolved Python project/dependency imports; functioning imports were confirmed through the project virtual environment, compilation, tests, and dependency checks. No claim of zero host-LSP warnings is made.

The application is a single-user local demo with no authentication. Container-local SQLite is not durable hosted storage. Neither a production deployment nor a completed GitHub repository connection is established by these checks.
