# Spendwise — Smart Expense Management Agent

A landing-first, mobile-installable expense workspace with an explainable tool-using analysis agent. The new interface combines construction-operations information hierarchy with Nothing-inspired monochrome, licensed Doto dotted headings, restrained red controls, real shadcn components, Motion and Bklit charts. It does not copy Nothing branding or proprietary fonts. The exact supplied Dribbble image was unavailable, so this is an interpretation rather than a pixel-matched reproduction.

Spendwise records expenses and income, suggests categories, imports CSVs, manages monthly budgets, and explains monthly totals, comparisons, unusual transactions and forecasts using stored data. It never connects to banks, collects bank credentials or transfers money. The agent is deterministic and tool-based, not a general-purpose generative model. Financial prompts are informational and forecasts are estimates.

## Account privacy and entry flow

Opening `/` shows the public welcome page with illustrative figures only. Real Manus OAuth sign-in leads to `/overview`; Transactions, Budgets, Insights, Assistant and Account are private workspaces. Each API independently authenticates its session and scopes data to the server-derived account. There is no fake development account or production authentication bypass.

Private requests carry the UI's expected account as a comparison-only guard. A stale tab cannot replay an A queue into a B session after another tab switches accounts. Signing out stops private rendering and sync; offline sign-out remains locally locked across reloads until the server cookie can be cleared online, subject to normal browser-storage restrictions.

Legacy unowned SQLite rows remain unchanged and unclaimed in their old tables. Signing in does not assign them to the first user. New account tables are additive. Normal startup and first login create no demo data; synthetic examples require an explicit account-only action. Resetting examples is separate from restoring a personal backup.

## Development setup

Use Python 3.12, Node 22.23.4 and the pinned pnpm 11.25.0 package manager. From the repository root:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
corepack enable
corepack prepare pnpm@11.25.0 --activate
cd web
pnpm install --frozen-lockfile
pnpm build
cd ..
python run.py
```

FastAPI serves the built React frontend and API on port 3000. In Manus, the declared development command is managed by the platform; do not start a competing listener. After frontend edits, run `pnpm --dir web build` and reload. The root route is always the welcome screen. The manifest, service worker, hashed assets and icons are served by FastAPI.

The platform supplies `MANUS_PROJECT_ID`, `MANUS_OAUTH_PORTAL_URL`, `MANUS_OAUTH_API_URL` and `MANUS_JWT_SECRET`. Do not embed the signing secret or OAuth access tokens in the frontend. Outside Manus, an appropriately configured real provider integration is required; the app deliberately keeps private APIs logged out when identity cannot be verified. Plain local HTTP is not a replacement for the real HTTPS OAuth callback. Tests inject a test-only principal in isolated temporary databases, never in application runtime.

`DATABASE_URL` selects durable server storage. Without it, the workspace falls back to `data/database.sqlite` for staged development; a published container's SQLite filesystem is temporary. Enabling the Manus-managed database requires a separate approval because it is one-way and development and publication share its data. Do not describe the staged SQLite setup as durable cross-device production storage. No publication or native-store release is implied by a build or checkpoint.

The user has now approved and enabled this PWA project's managed database. The backend uses verified TLS and its synthetic restart marker passed read-back/cleanup. No legacy SQLite migration or native-database merge occurred. Actual published redeploy and physical installation remain unverified; automatic publication is still off.

## Phone installation and offline behavior

The mobile delivery is an installable web app (PWA), not an APK or iOS binary. On a supported HTTPS origin, use the app's Install control or the browser's install menu. On iPhone/iPad Safari, use Share → Add to Home Screen. Browser and embedded-frame restrictions can affect installation; use the app's standalone page where necessary.

After a verified account has loaded, the device stores that account's snapshot and pending edits in its own IndexedDB partition. Record/budget edits can be saved offline with visible pending status. On reconnect, operations are retried using stable IDs, expected revisions and account-scoped receipts; conflicting changes are surfaced, not silently overwritten. The service worker caches the public app shell/assets only, never authenticated API responses. Server analysis needs a connection; cached or unavailable states must not be mistaken for fresh analysis.

Offline access requires explicit continuation with a previously cached account on that device. Browser storage is not encrypted and is not a substitute for a device lock. Anyone who can use the browser profile may access its offline financial records. Avoid shared devices, sign out when finished, and keep a downloaded backup: browser clearing or storage eviction can remove local data, including unsynced edits.

## Backup, restore, and recovery

Account & Data exports a versioned, account-bound plaintext JSON backup with a SHA-256 integrity checksum. It contains private financial records, not login secrets. Store it securely. A checksum detects accidental changes; it is not encryption or an authenticity signature.

Restore is online-only and blocked while this device has pending edits. Uploading a file first validates and previews counts without replacing financial records. The user must explicitly confirm replacement. A preview expires in ten minutes and is rejected if the account changed meanwhile. Confirmation saves a private pre-restore recovery snapshot and replaces records in one transaction; failures leave the original state intact. Recovery snapshots use the same preview-and-confirm flow. Backups from another account are rejected. Other offline devices may subsequently report conflicts against the advanced revisions.

The durable local queue is re-read before confirmation. Edits saved in another tab during replacement remain pending rather than being erased, and a delayed response cannot replace a newer accepted snapshot. Export waits for known local pending edits to resolve because it downloads the server snapshot, not device-only work. The backup upload limit is 12 MiB.

See [privacy, sync and recovery](docs/privacy-sync-recovery.md) and the [API contract](docs/api-contract.md) for exact semantics and limits.

## CSV and agent use

CSV uploads are online and account-scoped. Required columns are `description`, `amount`, `transaction_date`; optional columns are `transaction_type` (default expense) and `category` (blank requests a suggestion). Files must be UTF-8 and at most 1 MiB / 5,000 data rows. Amounts are positive INR values with at most two decimal places; dates are valid non-future ISO dates on or after 1900-01-01. Valid rows import with row-specific errors for invalid rows. Re-importing the same file intentionally creates additional records; do not retry an uncertain CSV upload without checking the ledger.

The assistant supports monthly totals, category spending, two-month comparisons, budgets, anomaly review, saving prompts and next-month forecasts. Try “How much did I spend this month?”, “Compare October 2025 with September 2025”, or “Predict my expenses for next month”. Unsupported day/range queries ask for a supported calendar month rather than silently choosing one. Category-specific summary results explicitly label that their income total still covers all categories.

Use **Overview → Load sample workspace → confirm** for the full fictional salary/expense/budget example. Samples are marked, preserve ordinary records, and affect this account's totals/agent answers until cleared. Earnings and net-flow prompts are supported; income minus expenses is not a bank balance. The assistant uses internal FastAPI financial tools, not Gemini/OpenAI/another hosted LLM API. External identity calls support verified sign-in only.

## Source structure and checks

`app/` contains FastAPI routes, identity/session validation, SQLAlchemy models, the deterministic agent, financial tools and recovery/sync logic. `web/` contains React/Vite, shadcn/Bklit components, Motion styling, IndexedDB/outbox and the PWA shell. `tests/` uses temporary test-owned databases. `docs/` contains the current assignment report, viva guide and dated validation receipts; older version-one screenshots are historical and are not evidence of the new UI.

```bash
.venv/bin/pytest -q
pyright
.venv/bin/python -m compileall -q app run.py
pnpm --dir web typecheck
pnpm --dir web test
pnpm --dir web build
git diff --check
```

No browser screenshots or device-install claims are inferred from these checks. Actual OAuth behavior is implemented to the platform contract; contract unit tests do not prove every browser's third-party-cookie behavior. Container builds install and compile the frontend separately, then serve it with the Python backend.

## Assignment and repository handoff

The project supports the BTAM531 CIA-3 assignment (deadline in the supplied brief: 7 December 2026). The current report/viva material explains the understand → plan → execute → verify → respond agent design. Fill the academic identity fields before submission. A Manus checkpoint is not an accessible GitHub repository link: the authorized GitHub connection/transfer remains separate. Never commit `.env`, signing keys, local databases, exported backups or private recovery copies. This upgrade is not published automatically.

The current [project report](docs/project-report.md) and [viva guide](docs/viva-guide.md) distinguish the teacher's one-page PDF requirements from the pasted stack proposal. The actual implementation is React/Vite, a custom deterministic workflow, Manus OAuth and managed MySQL-compatible storage—not Next.js, LangGraph, Gemini or Firebase. The report is updated, but academic fields and an accessible GitHub link still need completion; no grade is guaranteed.
