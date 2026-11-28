# Spendwise 2 architecture

Spendwise is a React/TypeScript installable web app served by a Python FastAPI application. The public root is a privacy-safe landing page; real account sign-in opens Overview. The original college-assignment agent remains a deterministic tool-using workflow, now operating inside an authenticated account scope. The current product plan is in `../plan.md`, and the exact API surface is in `api-contract.md`.

## Application layers

The browser shell uses Vite, Tailwind 4, real shadcn components, Motion and Bklit charts. Doto is the licensed dot-display typeface; financial values use conventional legible numerals. The visual system interprets the supplied construction-operations dashboard structure using Nothing-inspired warm monochrome, original line/glyph motifs and restrained signal red. Blue/orange carry meaningful series/status distinctions. It is not an exact reproduction of the unavailable Dribbble screenshot or proprietary Nothing branding.

FastAPI serves page routes, manifest, service worker, icons and hashed assets from `web/dist`, plus JSON APIs. The container has a Node frontend build stage and Python runtime stage; production does not depend on a Vite dev server. Source modules remain separated by feature. The legacy Jinja/vanilla files are retained for source history, but are not the active page entry point.

The browser stores account-partitioned IndexedDB snapshots/outboxes. The service worker caches the public shell and static resources, never authenticated API or OAuth responses. Offline record and budget changes remain durable on that device until a verified same-account sync accepts them. Offline access is local-device access, not a substitute for server authentication; browser storage is not encrypted and can be cleared/evicted. Server-only analysis is unavailable or explicitly cached/stale when disconnected.

## Identity and authorization

Manus OAuth is the actual provider. Login state uses a browser-bound signed nonce cookie plus a one-use expiring server nonce. The callback exchanges the authorization code server-side, resolves the provider subject and sets `webdev_app_session`. Every private request validates HS256, expiry, `appId` and `openId`, including sessions injected by Preview or the non-public published gateway. Gateway first-time accounts are resolved using GetUserInfoWithJwt, not invented from a cookie name.

The stable account ID is derived server-side from project and subject. A request dependency creates an owner-scoped SQLAlchemy session. A shared query hook adds owner predicates to all owned ORM reads, including aggregates, agent tools, imports, sync and recovery. Tombstone filtering hides deleted financial rows unless an internal sync/restore read explicitly includes them. A write hook stamps account IDs, advances revisions/data versions and rejects cross-account writes or hard financial deletion. HTTP APIs never accept an owner selector.

Session cookies are HttpOnly/Secure/SameSite=None for HTTPS embedded Preview. Browser third-party-cookie policies can still block them. Mutation APIs require a custom verification header and do not grant credentialed cross-origin CORS permission. Private API responses are no-store. Platform analytics injection is disabled; this does not imply all platform/CDN logs cease.

## Persistence and migration

New account-owned tables are separate from the legacy unowned schema. `account_transactions` and `account_budgets` contain stable sync UUIDs, increasing revisions, tombstones and integer-paise money. Budget uniqueness is account/month/category. `account_agent_runs` stores account-scoped tool/answer summaries. Receipt, preview and recovery tables support retry safety and restore. `accounts` holds the current financial data version; `oauth_nonces` holds one-use sign-in state hashes. An additive schema marker records the private-table setup.

Legacy `transactions`, `budgets`, `agent_runs` and original rows are not renamed, destroyed, or assigned to the first login. A private integrity-checked pre-upgrade SQLite copy is outside the repository. Demo data is now explicit, labelled, and account-only rather than a global first-start seed.

SQLite is the staged development fallback. Durable cross-device deployment requires a server database. The Manus-managed MySQL-compatible database is the default intended target, but its one-way provisioning is awaiting explicit approval. Development and publication share that managed data; test suites therefore use their own temporary SQLite databases only. The adapter uses pool pre-ping and 240-second connection recycling for server storage. No public release is implied by a local build or checkpoint.

## Synchronization

A pull returns the complete authenticated account snapshot, including tombstones and its data version. The initial protocol deliberately does not promise incremental cursor pagination. A push accepts up to 100 validated operations with entity, sync UUID, unique operation UUID, expected base revision and payload. Account mutation locking serializes revision checks, financial writes and receipt recording. The same operation retried identically returns its original receipt; a reused ID with changed content is rejected. Stale updates or conflicting budget keys return explicit per-operation conflicts rather than last-write-wins.

All batch inputs validate before any financial writes. The browser must keep in-flight operation content immutable, persist its queue before success feedback, remove only acknowledged operations, and never send an old account's queue under a newly signed-in identity. Snapshot installation and remaining pending overlays belong to the same account partition. A failed refresh is not described as a failed durable local save.

## Backup and recovery

Portable backups contain versioned account-bound plaintext JSON records/budgets and an integrity checksum, not passwords or session tokens. Limits are 12 MiB and 20,000 entries per entity. Preview validates ownership, schema, checksum, field/date/money rules, duplicate UUIDs and budget keys without changing financial records. The token expires in ten minutes and is invalidated by intervening financial changes.

Explicit confirmation creates a private pre-restore backup and replaces the account's financial state in one database transaction. Missing rows become tombstones; existing revisions advance, so other offline devices surface conflicts instead of replaying stale edits invisibly. Failure rolls back the replacement and recovery creation. Recovery snapshots can be downloaded only by their owner and use the same preview/confirm flow. Restore is initially online-only and disabled by the UI while its device has pending edits. Demo reset is a different action, never a personal-data recovery claim.

## Agent and financial analysis

The typed workflow remains **understand → plan → execute → verify → respond**. It recognizes supported calendar-month/category questions, chooses registered read-only tools, queries actual account-owned data, checks numeric/period consistency and composes a grounded answer with a visible trace. There is no paid LLM or bank API dependency. Broad conversational understanding remains outside its vocabulary.

Money is integer paise internally. The planner rejects malformed dates, unsupported day/range requests and ambiguous month pairs. Explicit forecast months denote target months; bare/next-month forecasts target the following selected month. The verifier checks target months even for insufficient-history results. Category-filtered expense summaries explicitly label that income still covers all categories. Anomalies combine robust evidence with IsolationForest candidates when sufficient history exists. Forecasts use observed complete months, exclude incomplete current spending, and label residual-spread ranges as not confidence intervals.

## Project structure

`app/auth.py` owns identity and OAuth sessions. `app/database.py` owns engine/session setup, additive initialization, account query/write hooks and account-only synthetic seeding. `app/models/` and `app/schemas/` define persistence and validated inputs. `app/api/` separates the overview, transaction, budget, analysis, agent, sync and recovery endpoints. `app/agent/`, `app/tools/` and `app/services/` contain the typed workflow, executable financial tools and calculations/import logic.

`web/` owns the frontend source, component registry outputs, device storage/outbox, visual styles, install metadata and public shell. `tests/` owns isolated unit/integration tests and test-only identity injection; production has no such identity bypass. `docs/` records architecture and contracts. Original report PDF/screenshots are version-1 assignment artifacts, not visual evidence of the redesigned interface. Secrets, local databases, exported backups, private recovery copies, dependencies and generated output are excluded from Git.
