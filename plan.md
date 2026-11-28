# Spendwise — mobile, privacy, and visualization redesign

## Product direction

Spendwise should feel like a financial operations workspace: warm off-white working surfaces, graphite/black navigation, compact status-forward cards, dotted display moments and restrained signal-red actions. Blue/orange remain semantic chart distinctions, not the dominant theme. The Construction Management UI reference describes project monitoring, planned-versus-built progress, schedules, RFIs, and insights. Translate those roles rather than copying construction labels: planned spend becomes budget, built progress becomes actual spend, schedule becomes the monthly transaction timeline, RFIs become exception-review prompts, and project insights become transparent forecasts and grounded recommendations.

Keep financial caveats close to the figures they qualify. A forecast is never styled or labelled as recorded spending. Every data panel states its date range, whether data is cached or stale, and whether the current device has queued changes. Do not use charts as decoration or add interface-behavior tracking. This application stores financial records that the user deliberately enters; it does not connect to banks or transfer money.

The exact Dribbble image is not available through the supplied page in the current browser. Its written description and the user's Bklit chart reference are available. The visual specification is therefore a faithful operations-dashboard-inspired direction, not a claim of pixel-matching the shot. A screenshot upload would let the component, spacing, and responsive details be matched more closely.

## Landing-first user journey

On first open, show a focused welcome/landing screen before any private data view. It explains the local-first, account-owned expense workspace, previews planned-versus-actual and insights UI using non-sensitive illustrative samples, and presents a clear sign-in/continue action. No real account figures appear before authentication. After authentication, route to the user's private Overview. A returning user with an unlocked offline session may open their cached Overview directly. The landing page is not a fake dashboard and must not show another account's figures.

The intended route sequence is `Welcome → Sign in → Your private Overview`, with direct routes for Transactions, Budgets, Insights, Assistant, and Account & Data. Login is a real identity flow, not a fake development user. Logout clears rendered and in-memory values; unsynced offline edits remain visibly assigned to that local account and never move to another account's queue.

## Visual direction and responsive components

Blend the operations-desk structure of the supplied construction-management Dribbble reference with a restrained Nothing-inspired vocabulary: high-contrast monochrome surfaces, precise mono labels, dotted display lettering for the brand/section moments, glyph-like original line icons, and a small signal-red accent. Do not use Nothing's wordmark, proprietary font, or copied icon assets. Use a licensed font or custom dot-rendering treatment for short display text; conventional highly legible body and financial numerals remain the default for balances, tables, validation messages, and analysis. Preserve blue/orange chart signals when they encode actual/forecast or budget state. Semantic chart meaning, contrast, screen readers, and reduced-motion preferences take priority over brand decoration.

**Welcome** uses a compact brand bar, prominent dotted headline, one-line explanation, illustrative non-sensitive chart motif, trust points for own-account data/offline entry/reconnect sync, and a clear sign-in button. On phones it becomes a single-column page with the action above any decorative chart. Do not display seeded or cached private amounts on this public entry screen.

**Overview** is a monthly command center. Show expenses, income, balance, budget remaining, and synchronization state above a wide planned-versus-actual trend. Pair the trend with a compact category-share ring and budget status list. Mark a forecast hand-off and shade a range only when its uncertainty meaning can be explained. Follow with recent activity and actionable budget or exception cards. Use Bklit area/ring/sparkline components on the React web/PWA track and preserve readable labels/tables so charts are not the only way to read values.

**Transactions** is an operations ledger. On desktop use a searchable, sortable table with month/type/category filters; on small screens use readable transaction cards with amount, date, category, and sync state. Preserve filters across pagination and show when search is loading. Each offline edit is visibly marked as saved on this device and waiting to sync; deletion remains recoverable until the server accepts the tombstone.

**Budgets** is planned-versus-actual monitoring. Display overall and category limits with amount spent, remaining, and utilization. Make thresholds visible through both text and color. Editing a budget must not silently change its identity by creating a second period/category record. Save and refresh states are distinct.

**Insights** separates review prompts from model outputs. Show anomaly method/evidence and a forecast with the complete-history window and a plainly labelled historical residual range, not a confidence interval. When disconnected, show the last-calculated timestamp and stale state rather than presenting an old result as live.

**Assistant** shows the user's query, selected tools, result verification, and grounded answer. Each concurrent request owns its response slot. Online analysis is server-authoritative and account-scoped. Offline, either provide a clearly labelled local summary supported by cached records or state which analysis requires a connection; never fabricate an online-agent result.

**Account and Data** includes sign-in/out, device/offline status, download backup, preview restore, explicit restore confirmation, and a distinct restore-to-demo-baseline action if that is the intended meaning of “original state.”

## Mobile delivery assumption

The existing web application remains a FastAPI-served, installable PWA with its own account-scoped browser cache and server sync. A separate Expo/React Native Android/iOS app has also been implemented in its own managed Mobile project with its own database. The PWA and native app do not automatically share or migrate records. Use the same PWA website in a desktop browser and as an installed PWA on a phone to use one PWA account/backend across those two PWA clients; that is distinct from the native app's data plane. Neither existing project should be described as a released phone binary without a successful platform build and device test.

## Architecture and user-data ownership

Retain the Python FastAPI analysis/agent backend. Add a real authenticated principal and derive ownership on the server. Follow the platform's Manus OAuth contract by default because the user has not specified another provider. Link records to the stable authenticated account identifier and apply the owner predicate to every transaction/budget lookup, create/update/delete, import, aggregate, dashboard, forecast, anomaly analysis, agent query/history, demo operation, export, restore, and sync request. Never trust a client-supplied owner ID. On account switch, stop old sync and clear old rendered data before loading the new partition.

Use persistent account storage for cross-device online sync. The Webdev project's managed database is currently disabled; enabling it is one-way, and development and published workloads share its data. Implement and test additive migrations against isolated databases first, then obtain the needed confirmation before provisioning the shared managed database. Do not test destructive migrations or seed/reset operations against production data.

Existing legacy records have no owner key. Preserve them as unclaimed until an explicit one-time claim/export choice; never assign them silently to whichever account signs in first. Keep synthetic examples explicitly labelled and per-account or opt-in. Replace global demo-seed state with account-aware idempotent seed state.

## Offline and online synchronization

The browser owns an IndexedDB store partitioned by authenticated account ID. A shell service worker enables app launch and cached resources offline; it does not cache authenticated API responses in a shared browser cache. Store pending mutations in an ordered outbox with client-generated stable IDs and idempotency keys. Use server revisions, update timestamps, and deletion tombstones so retry cannot duplicate rows or resurrect deletes. Push returns per-operation results and a complete accepted snapshot. Pull initially returns a full account snapshot including tombstones and an increasing account data version, not an incremental cursor. Return a documented conflict response rather than silently applying last-write-wins to financial records.

Offline dashboards recompute supported totals and category/budget status from local records. Mark cached content and pending writes visibly. On reconnect, synchronize in order, preserve local edits until acknowledged, and show failed operations with retry or conflict resolution. Account changes never replay a different account's queue. Online data is authoritative only after the server accepts the operation.

## Backup and restoration

Keep “restore demo defaults,” “restore a backup,” and “clear my data” as distinct actions. Export an authenticated, versioned backup containing an account binding, schema version, export timestamp, records, budgets, and integrity checksum. Restore begins as a preview: verify account binding, schema, field/amount/date constraints, row counts, and conflicts without writing financial records. A confirmed replace first creates a recoverable pre-restore backup, then performs the replacement atomically; failed validation or transaction leaves the original database intact. Never silently merge or replace. Restore is initially online-only and blocked while this device has queued edits; after confirmation, install the accepted account snapshot locally. Do not enqueue cross-account imports or claim offline restore is already supported.

The existing reset/clear functions operate only on synthetic demo rows; they are not a user-data backup system. Preserve this distinction in labels and confirmation copy. A pre-upgrade integrity-checked SQLite recovery copy is stored privately in the workspace and has not been uploaded or committed.

## UI technology and motion

For the PWA, establish a React + TypeScript + Tailwind 4 Vite frontend served by the existing FastAPI application. Use the open-code shadcn component model, install only the components required by the flows, then preview Animate UI's `animate all --dry-run` output before applying the requested CLI. The CLI changes component imports/classes in place, so run it only after real shadcn components and configuration exist. Use Motion for purposeful compositor-friendly transitions and chart interactions; respect `prefers-reduced-motion`, do not hide primary content on first paint, avoid constant chart motion, and provide a final-state render under reduced motion. Use Bklit area/ring charts with app-owned `--chart-*` tokens and accessible adjacent values. If the user chooses native, select React Native-compatible components and animations instead.

The free `motion-ai` installer was run in an isolated tooling workspace. It installs agent guidance/MCP configuration, not application runtime effects, and its Claude Code MCP is not connected to the Manus session. The actual `web/` frontend now includes Motion runtime effects, real shadcn components and Bklit chart source. Animate UI's requested `animate all` rewrite was reviewed with a dry run and applied against the real `components.json`. Doto and Inter fonts are self-hosted. The production build, typed source and offline outbox tests are validated without claiming browser or phone-install verification.

## Confirmed defects to fix first

Focused audits confirmed stale filter/page responses can render over newer selections; overlapping assistant replies can overwrite the wrong message; save success can be incorrectly presented as save failure when refresh fails; changing a budget's month/category during edit can leave the old budget behind; and a category-only monthly-summary result includes an unlabeled income total for all categories. Add regressions for each chosen fix. Also bound supported query periods to safe calendar ranges and reject unsupported date/range language rather than silently analyzing a different month.

## Project structure after the PWA selection

- `app/` remains the Python API/agent and isolated test app. Authentication, account dependency, versioned sync, export/restore, and migrations live in focused modules rather than one route file.
- `web/` (or another dedicated frontend source directory) owns React/Vite PWA source, shadcn components, Bklit chart source, service worker, and IndexedDB/outbox code. A repeatable production build emits static files for FastAPI to serve.
- `tests/` adds cross-account authorization, migration, idempotent sync, conflict/tombstone, backup validation/atomic rollback, and offline-queue semantics in test-owned databases only.
- `docs/` records API, privacy/sync/backup semantics, design-reference caveat, and phone-install steps matching the actual deliverable.

The staged sequence is: fix isolated query/UI defects and verify them; implement the landing-first PWA and private OAuth boundary; add isolated account schema/migration; add offline sync; add backup/restore; polish the visual system and motion; then build, checkpoint, and provide a repository-ready source package. The user's repository remains pending; current changes are made in the existing Manus-managed project until a repository transfer is authorized.


## Clear destinations, assistant history, guided demo and cross-device use

The same PWA should be legible both in a normal browser and when installed. In browser display mode, put every primary destination in a visible top navigation bar: Overview, Transactions, Budgets, Insights, Ask Spendwise and Account & Data. On narrow browser screens the top navigation may scroll horizontally but must not be hidden in a blocking `More` dialog. In standalone PWA display mode (including the iOS standalone signal), replace the browser nav with one thumb-reachable circular glass-style menu button and a compact anchored panel containing all destinations. The panel is non-modal, sized to its content, closes on Escape, outside press or destination selection, and must never lock or obscure half the page. Reduced motion, safe areas, visible focus and screen-reader labels remain required.

Make the assistant destination unmistakable as **Ask Spendwise**. Add an account-scoped list of recent one-question sessions on `/assistant`, drawing from existing `AgentRun` rows (`query`, intent, read-only tool names and saved answer summary). Selecting an item opens its saved question/summary; rerunning it explicitly recalculates using the current signed-in account. Do not imply multi-turn conversational memory: this agent is a deterministic finite-tool analysis agent, not an unrestricted LLM. The same account's server-backed history can appear on the phone-installed PWA and computer browser once durable server storage is enabled; history is hidden offline rather than fabricated.

Place a first-run, visual `How to use Spendwise` strip on Overview: add a transaction → set or try a monthly budget → ask the assistant → install the PWA and check sync. Every step links to its actual destination. In Budgets, include a clearly labelled **Try demo budget** action that asks before inserting only explicit synthetic demo rows through the existing account-owned demo seed. The current seed includes a Food budget and sample Food expenses; mark sample budget cards as `SAMPLE` and provide an easy path to `Account & Data` to clear them. No demo records are created at startup, on login, or without this user action; personal records are preserved.

Cross-device PWA instructions must tell the user to install/open the same PWA on the phone and use the same verified account in their computer browser. Existing IndexedDB queue and server conflict/retry semantics remain authoritative. The Web project's managed database is currently disabled; robust durable cross-device records/chat history require separate explicit approval to provision its one-way managed MySQL capability. Do not enable it, silently migrate SQLite rows, or imply it shares with the native project's independent managed database. The native app's in-app camera plus local ML Kit OCR can prefill a reviewed transaction; no LLM is currently active in either app, and a cloud LLM/photo upload requires a separately clear user-consented data path.

## Approved durable-storage and offline verification follow-up — 29 November 2026

The user explicitly requested enabling durable server storage and verifying persistence across redeploys, plus the full test suite and PWA install/offline verification. Enable this PWA project's one-way managed MySQL capability; development and published instances share it. Create only the existing additive account-scoped application schema, with no automatic demo seed and no migration or ownership claim over SQLite/legacy records. Preserve the old SQLite copy unchanged. The separate native app database remains independent.

Use the existing SQLAlchemy/PyMySQL adapter and runtime DATABASE_URL, with pooled connections recycled before managed idle expiry. Verify a clearly synthetic validation account/record across the managed development server's replacement and fresh backend instances; never write a test financial record under the user's account. Separate evidence of service restart/fresh instance from an actual published-container redeploy. Do not conflate checkpoint saving with publication. PWA tests should run with the real built service worker enabled and exercise offline reload, complete static assets, account-partitioned record access and outbox replay; do not claim a physical phone install from headless browser evidence.

## Complete sample workspace and CIA-3 alignment — 29 November 2026

The user requests a clear mockup dataset with income, expenses, earned/spent/remaining figures and agent access to that data, plus an explanation of API use and alignment with the supplied CIA-3 PDF. Reuse the existing seven-month explicitly synthetic salary/expense/budget dataset rather than create fake personal figures. Put a confirmed Load sample workspace action directly on Overview, retain account scope and pending-edit checks, and label mixed sample/personal totals. The public landing remains fictional and private-data-free, but its illustrative income, expenses and net flow should be arithmetically consistent and clearly labelled.

Extend the supported deterministic summary vocabulary to recorded earnings/net-flow prompts and show income minus expenses in verified answers, without representing that number as a bank balance, assets, debt or money already possessed. The agent continues to query the authenticated account's server-saved records; no new cloud LLM, device GPU runtime or silent photo/API transmission is requested here. A confirmed first-account-creation race seen in the managed runtime should be corrected with a narrow transaction-safe retry, not by overwriting any existing account.

Treat the one-page CIA-3 PDF as the authoritative teacher requirements (Python software agent, real-world problem, functionality, report/source/screenshots and accessible GitHub link). The pasted stack recommendations are a separate, more specific design proposal; explain honestly that the actual project uses a custom deterministic workflow, not LangGraph/Gemini/Next.js/Firebase/Pandas. Record submission gaps rather than promise a grade, and keep publication/repository transfer separate from this update.
