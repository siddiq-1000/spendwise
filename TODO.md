# Smart Expense Management Agent — delivery checklist

This checklist preserves prior delivery phases. The latest “Full-suite, installation/offline and durable-storage verification” section supersedes earlier disabled-storage and no-browser status notes.

## 1. Dashboard and spending overview
- [x] Provide a working dashboard that shows monthly expenses, income, remaining budget, category-wise spending, monthly spending trends, budget progress, and recent transactions.
- [x] Use actual transaction and budget data for dashboard figures; show clear empty states when a period has no records.
- [x] Distinguish actual recorded spending from any forecast or estimate.

## 2. Transaction management and CSV import
- [x] Let the user add, edit, delete, filter, and search expense and income transactions.
- [x] Store a transaction's description, amount, date, and category; validate required values and amounts.
- [x] Suggest categories from transaction descriptions and allow the user to correct an incorrect suggestion.
- [x] Support CSV transaction import with required-column validation and row-level success/error feedback; do not silently accept malformed rows.
- [x] Require confirmation before destructive transaction deletion.

## 3. Monthly budget management
- [x] Let the user create and update monthly overall and category budgets.
- [x] Compare actual expenses with the matching budget period; show amount spent, limit, remaining amount, and progress.
- [x] Identify budgets approaching or exceeding their limits and show excessive category spending clearly.
- [x] Require confirmation before destructive budget deletion.

## 4. Tool-using AI assistant
- [x] Provide a natural-language assistant for supported expense questions, including monthly totals, highest-spend categories, month comparisons, reasons for category increases, budget status, unusual expenses, saving suggestions, and expense forecasts.
- [x] Interpret a request, select and run appropriate analysis tools on stored transaction data, verify the tool outputs, and respond with grounded figures rather than inventing financial information.
- [x] Return the resolved intent and selected tool names as an explainable agent trace suitable for a live demonstration and viva.
- [x] Clarify ambiguous requests or state when a request is unsupported instead of guessing.
- [x] Report insufficient history where analysis or forecasting is not reliable; label forecasts as estimates, not actual spending.
- [x] Keep the core agent functional without a paid or external model API key.

## 5. Intelligent financial analysis
- [x] Calculate monthly expense/income summaries and category spending from the stored records.
- [x] Compare monthly spending and identify categories that explain increases or decreases.
- [x] Detect unusual transactions and show evidence or the analysis method behind a flag.
- [x] Estimate upcoming monthly expenses from available historical data and state when there is too little data for a reliable forecast.
- [x] Generate practical saving suggestions based on actual category spending and budget status; do not present suggestions as guaranteed financial advice.

## 6. Local data, demo safety, and interface
- [x] Store records locally in SQLite; use integer paise values internally for INR money amounts to avoid floating-point errors.
- [x] Label synthetic demo records clearly in the UI and storage, and provide an explicit way to reset or clear demo data.
- [x] Do not connect to banks, collect bank credentials, execute transfers, or make financial transactions.
- [x] Provide a responsive, professional financial dashboard with clear charts/statistics and a dedicated assistant area.
- [x] Validate transaction, budget, date, amount, category, and import inputs, with user-readable error messages.

## 7. Assignment submission package
- [x] Deliver a working software-based AI agent project and complete Python source code.
- [x] Include `requirements.txt`, a `README.md`, architecture documentation, AI-agent workflow explanation, test cases, and instructions for local setup/run.
- [x] Include a project report suitable for the BTAM531 CIA-3 assignment, explaining the problem, architecture, agent design, implementation, testing, and limitations.
- [x] Capture genuine screenshots of the working application for submission.
- [ ] Keep the repository GitHub-ready: include all required source/project files, exclude secrets and local database contents, and provide a working accessible GitHub repository link after an authorized repository connection/push succeeds.
- [x] Ensure the implementation demonstrates actual agent functionality and is explainable during the viva.
- [x] The assignment deadline shown in the supplied brief is 7 December 2026.

## Historical version-1 delivery evidence

Version 1 delivered the source, report, screenshots, README and viva/architecture/API documentation. Its recorded validation was 29 tests passed. The genuine desktop/mobile screenshots and original report are version-1 artifacts, not evidence of the new PWA. Current upgrade evidence is recorded in docs/test-results.md.

The accessible GitHub repository link remains outstanding until an authorized GitHub connection and transfer succeeds. No public deployment has been performed. Version 1 was a local single-user demonstration; the current upgrade below replaces that runtime with real account authentication and deliberately leaves its legacy unowned data untouched.

## User-requested visual update — 28 November 2026

- [x] Adapt the interface to the supplied Construction Management App UI/UX reference: bright operational workspace, deep navy navigation, blue charts, and orange progress/status accents.
- [x] Preserve the working expense, budget, CSV, analysis, and tool-using agent flows.
- [x] Refresh desktop/mobile screenshots and the project report for the updated interface.

The exact reference image did not render in the available browser; `docs/design-reference.md` records the source and the described operations-dashboard language used for the adaptation. Final updated checks: 29 tests passed, JavaScript syntax/Python compilation/dependency checks passed. The accessible GitHub repository connection remains pending owner confirmation; no public deployment is claimed.

## Mobile, own-data, recovery and engineered visualization upgrade

- [ ] Make the application downloadable/installable on a phone in the mobile format selected by the user; do not claim a native APK or iOS release based on a web preview. **PWA implementation is prepared as the compatible provisional default; an actual phone install and any native-format choice are not verified.**
- [x] Allow each authenticated user to see, query, edit and analyze only their own data. Server-derived ownership must cover records, budgets, imports, aggregates, agent history, sync and recovery; do not introduce third-party interface tracking.
- [x] Keep core record/budget work usable offline with durable on-device storage and clear freshness/pending states, and support authenticated online synchronization with retry-safe operation IDs and explicit conflicts. Never replay another account's queue.
- [x] Fix actual query and interaction issues found by the audit before repository handoff, including stale requests, overlapping assistant replies, misleading budget editing and save/refresh errors.
- [x] Provide account-bound backup and restore to a validated original snapshot, with preview, explicit confirmation, atomic replacement and a recoverable pre-restore state. Preserve legacy data instead of guessing its account owner.
- [x] Refine the supplied construction-dashboard design with accessible mobile flows, nice purpose-driven motion and a reduced-motion path. Use compatible real shadcn components, Motion and Animate UI tooling, and Bklit's engineered chart/data-visualization components.

A private integrity-checked SQLite recovery copy remains outside Git and has not been uploaded. The account/outbox/recovery implementation is validated in isolated storage. Managed durable server storage remains disabled pending approval; development SQLite is not durable published-container storage. Browser cache eviction can remove on-device data, so downloaded backups remain important.

## Landing-first, Nothing-inspired application entry

- [x] Show a privacy-safe landing page first when opening the app, with account entry leading to that account's Overview; never show real account figures on the public landing.
- [x] Use original glyph-like icons and licensed dotted display lettering inspired by Nothing's monochrome design language, without proprietary logos/fonts; keep financial values legible.
- [x] Preserve the construction-operations information hierarchy and semantic chart colors while integrating real shadcn, Motion, Animate UI, and Bklit components.

Upgrade validation: 67 backend tests and 12 frontend tests pass; CLI pyright reports zero errors/warnings; the locked frontend install, TypeScript checks, production build, worker syntax, Python compilation and dependency checks pass. The independent read-only review's stylesheet-precache and cross-tab restore defects are fixed. The complete hashed stylesheet/font/page-chunk precache is validated. No browser/screenshot/device verification, shared-database provisioning, publication or GitHub transfer is claimed.

## Monthly Control action contrast correction

- [x] Ensure the Add Budget primary button uses bright white text on its dark background, rather than inheriting a gray/dark label from the global button reset; preserve the existing budget workflow and other component variants.

The button reset now lives in the base cascade layer; the default action foreground token is pure white. Two new source-level regressions, the existing frontend tests, TypeScript checks and the production build pass. No private records were changed.


## Navigation, chat discovery, demo and cross-device onboarding — 28 November 2026

- [x] In normal browser mode, show a visible top navigation bar for Overview, Transactions, Budgets, Insights, Ask Spendwise, and Account & Data. On narrow browser screens, keep these reachable via a horizontal top navigation rather than hiding them behind a blocking overlay.
- [x] In installed PWA standalone mode, use a thumb-reachable circular glass-style navigation button that opens a compact, content-sized panel. Escape, outside press, and destination selection close it; no half-screen blocking/frozen `More` sheet remains. Keep focus states, safe areas and reduced motion.
- [x] Make the existing assistant an obvious Ask Spendwise destination. Show recent account-owned questions with saved answer summaries and tools; selecting one opens its historic answer, and re-asking reruns it explicitly. Label this as single-question deterministic analysis, not a persistent multi-turn/general LLM chat.
- [x] Put a concise visual How to Use path on Overview, with direct actions to add an expense/income, create or preview a budget, ask the assistant, install the PWA and inspect sync status.
- [x] Add a clearly labelled Try demo budget flow in Budgets. It requires explicit confirmation, loads only the existing synthetic sample rows and budget, labels sample budgets as SAMPLE, and leaves personal transactions/budgets untouched; users can clear synthetic records from Account & Data.
- [x] Explain how to use the same PWA and verified account on a phone and computer. Do not claim durable cross-device sync until the Web project's separately approved managed database is provisioned; do not imply the native app's independent database is shared or import any legacy/local data without approval.

Do not provision the Web project's managed database without the user's explicit confirmation of its one-way enablement and shared development/published data scope. The native Mobile project already has its own separate managed database and remains independent of this PWA.

Delivery evidence: 70 backend tests, 17 frontend tests, TypeScript/build, pyright, asset/HTTP checks and nine synthetic-only browser interaction checks pass. Eleven actual UI captures (with test-only authentication and isolated synthetic SQLite) show the requested mockups. Physical PWA installation and real OAuth/browser-cookie behavior remain unverified; PWA managed durable storage is still disabled, separate native storage is not merged, and no publication or receipt-photo/cloud-LLM flow is claimed.

## Full-suite, installation/offline and durable-storage verification — 29 November 2026

- [x] Run the full backend/frontend suites and review the latest reports, recording warnings, failures and coverage limits.
- [x] Test the PWA installation flow and verify offline caching behavior with the real built service worker; distinguish installability/automated browser checks from a physical phone install.
- [x] Enable the PWA's managed durable server storage as now explicitly requested. Preserve SQLite/legacy data without automatic migration, maintain authenticated owner scope, and do not merge the native app database.
- [ ] Verify data persistence across redeploys, recording separately any restart/fresh-process evidence and an actual published-container redeploy. Use only explicitly synthetic validation markers/records; never touch personal or legacy rows.

Current evidence: 74 backend tests and 17 frontend tests pass; CLI Pyright reports zero errors/warnings, and typecheck/build/compilation/dependency/worker syntax checks pass. The real-worker browser harness reports 17 passed checks with two informational install-platform caveats, including offline deep reload and retained queued edit followed by one successful sync. Live HTTPS worker activation, full asset caching and the app's real installation action were checked separately. Physical phone/OS installation remains unverified.

The managed MySQL-compatible database now initializes successfully over verified TLS. One synthetic metadata marker survived replacement of development process 34882/generation 6 by 35575/generation 7 and was cleaned up; the managed financial tables remain empty. No SQLite/legacy migration occurred. A published redeploy is not verified: no published deployment exists, private-publication permission is pending, and auto-publish remains off. Detailed receipts and limits are in `docs/test-results.md`.

## Complete sample workspace and CIA-3 explanation — 29 November 2026

- [x] Make sample income, expense, earned/spent/net figures easy to see from Overview, with a confirmed sample-workspace action, explicit synthetic/mixed-total labels and no automatic personal-data replacement.
- [x] Let the existing account-scoped agent answer supported earned/spent/net-flow questions from the saved dataset; distinguish income minus expenses from an actual bank balance and keep LLM/API claims accurate.
- [x] Explain the actual APIs/architecture and compare the implementation to the supplied CIA-3 PDF, distinguishing its official requirements from the separately pasted stack recommendation; identify report/GitHub/submission gaps honestly.
- [x] Correct the confirmed simultaneous-first-login account-creation race without overwriting an existing account or weakening identity validation.

Full-suite evidence: 81 backend tests and 20 frontend tests pass; typecheck/build, Pyright zero errors/warnings, compilation/dependencies and a complete 46-asset precache pass. The updated report/viva guide explicitly retain the unfinished accessible GitHub link and academic fields. Samples remain opt-in and are not silently loaded into the user's managed account.

Focused synthetic browser evidence: 23 checks pass with no failures, including real sample reset/sync/agent APIs, Cancel creating no records, matching Overview/agent figures, 320px/390px fit and all four phone financial cards visibly in view. Six current synthetic screenshots, including the non-blocking load progress, and the exact receipt are saved in `docs/screenshots/cia3-demo/`. The phone panel's desktop flex basis is removed at the mobile breakpoint to avoid unnecessary blank space before the figures. No personal managed financial rows were accessed for these captures.

## Non-blocking synthetic sample loading — 29 November 2026

- [x] After the user confirms loading synthetic income, expenses and budgets, close the confirmation modal immediately, allow navigation while the account-scoped save is pending, display persistent loading/success/error status, and prevent duplicate reset requests until the current operation finishes.

The controlled-delay regression intentionally waits 6.5 seconds before forwarding the POST to the real sample endpoint of a disposable SQLite test server. All 23 focused checks pass: the app remains navigable and returns the same record totals after the save; one confirmation sends one reset request. This reproduces delayed feedback without opening or changing the user's financial records. The controlled delay is not a measured production database duration.
