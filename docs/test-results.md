# Spendwise 2 validation evidence

## Current result — 29 November 2026 (28 November UTC)

This section supersedes the historical storage and browser limitations recorded in earlier sections below. The backend now uses the PWA project's managed MySQL-compatible database over verified TLS. The native Mobile project's separate storage remains independent. Automatic publication is still off, and no published deployment exists yet.

| Check | Latest observed result |
| --- | --- |
| Full backend suite | **81 passed**, one upstream Starlette/AnyIO deprecation warning |
| Full frontend suite | **20 passed**, zero failed/skipped |
| TypeScript, CLI Pyright, build, compilation, dependencies, worker syntax, Git whitespace | Passed; Pyright **0 errors / 0 warnings** |
| Real service-worker offline/reconnect harness | Prior build: **17 checks passed**, 2 informational installation-platform caveats, zero failures; current 46-asset precache statically validated |
| Managed database and genuine development-process restart | Verified TLS, schema/readiness, durable-storage flag, exact marker read-back and cleanup passed |
| Physical phone install / actual published redeploy | **Not verified**; publication permission remains pending |

Detailed current evidence and boundaries are in the final section, “Full-suite, real-worker offline and managed durability verification.” Earlier counts, screenshots and disabled-storage statements describe their own historical checkpoints, not this current result.

Validated on 28 November 2026 in the Ubuntu sandbox with Python 3.12, Node 22.23.4 and pnpm 11.25.0. Backend tests use isolated temporary SQLite databases and test-only dependency injection; they never bypass runtime authentication or write the shared managed database.

## Automated checks

`.venv/bin/pytest -q` passed **67 tests** in the recorded final run. One upstream Starlette/AnyIO deprecation warning remains. CLI `pyright` reported **0 errors and 0 warnings**. Python compilation, `.venv/bin/pip check`, the retained vanilla JavaScript syntax check and `git diff --check` passed.

The backend suite covers financial CRUD/validation/imports, exact integer paise, budget usage, calendar/query boundaries, explicit forecast targets and insufficient history, grounded agent verification, authenticated account isolation, real OAuth/JWT/state contracts with mocked provider responses only in pytest, additive legacy preservation, UUID sync receipts, identical concurrent retries, changed-operation rejection, revision conflicts, tombstones, validate-before-write rollback, account-bound checksummed backup preview and atomic recovery replacement. A stale-tab regression verifies that an account-A expected-owner header with a B session is rejected before financial writes; missing private mutation bindings are rejected as well.

`pnpm --dir web install --frozen-lockfile`, TypeScript checks and the production frontend build passed. **12 frontend tests** passed. They cover exact money/projection behavior plus persisted IndexedDB outbox interruption recovery, immutable uncertain retry contents, ordered dependent revisions, explicit rejection correction with a fresh ID, uncertain-create deletion, attempted-request non-rebasing, atomic outgoing-content selection, restore-during-edit retention and late-response snapshot monotonicity. IndexedDB behavior is tested with the test-only fake-indexeddb package; these are not browser end-to-end tests.

The generated worker has no unresolved build placeholders. A static manifest-to-precache check verified **39 hashed assets**, including every emitted CSS file, self-hosted font and lazy page chunk, and confirmed every precached file exists. Worker syntax passed. API/OAuth prefixes are excluded from worker caching. Update activation waits for existing clients to close rather than deleting their matching asset cache mid-session.

## Independent integration review

One read-only shared-sandbox reviewer traced the new privacy, offline, restore and PWA integration without modifying files or using a browser. It confirmed that the original precache omitted Vite's separate CSS array and that installing a restore response could erase an edit written by another tab. Both were corrected. The parent also fixed previously identified attempted-operation coalescing, interrupted inflight work, same-record batching and stale-cookie account intent before final checks. Active tabs use Web Locks when available; the fallback uses immutable requests and account-scoped server receipts. Committed partition changes notify other tabs with BroadcastChannel, with focus/reconnect/reload fallback.

## Live HTTP evidence

The managed FastAPI command was restarted after the final backend integration. HTTP checks validate health/readiness, the exact seven-page route manifest, compiled React shell serving, the application-owned PWA manifest and worker, icons, original brand mark, hashed assets, missing-asset 404 behavior, and unauthenticated private API denials. Logged-out `/api/auth/me` reports `user: null` and `durable_storage: false` in staged SQLite. These checks do not write private financial data or establish browser login/install success.

## Evidence limits and release status

No browser inspection, screenshots, Playwright/Puppeteer run or physical phone-install test was performed for this upgrade. Actual third-party-cookie behavior, embedded OAuth and installation vary by browser and still require device/browser verification. The implementation is a PWA, not an APK, iOS binary or App Store release. The Dockerfile's separate locked frontend-build stage is present, but the sandbox has no Docker engine, so no container-build result is claimed.

Managed durable database provisioning remains disabled pending the user's separate approval. Container-local SQLite is staged development storage, not durable cross-device production persistence. No publication or GitHub repository transfer is claimed. The pre-upgrade private SQLite recovery copy remains outside the repository and is neither committed nor uploaded. The plaintext JSON backup is checksummed, not encrypted or cryptographically signed.

Host-managed diagnostics are registered for Python, JavaScript, TypeScript, JSON, HTML and CSS. Some host Python import diagnostics can reflect its stale interpreter/module state; the recorded zero-error result belongs to the actual CLI pyright run with the working project environment, not a claim that every host diagnostic stream is empty.

## Historical version-1 artifacts

The existing `docs/screenshots/`, `docs/project-report.md` and `docs/Project_Report.pdf` were created for version 1, whose recorded backend suite passed 29 tests. Their single-user/no-auth screenshots and demo figures are historical and are not current upgrade evidence. Update those academic artifacts and personal details before final assignment submission.

## Monthly Control button contrast correction

The unlayered global `button { color: inherit; }` reset was overriding Tailwind component text-color utilities. It now resides in `@layer base`, so the default button foreground takes precedence. The primary foreground token is pure white (`#ffffff`). Add Budget and other default primary actions retain their original behavior; no financial records or budget API logic changed.

The frontend suite now passes **14 tests**, including two source-level style regressions. TypeScript checking, the production build and `git diff --check` pass. Parsing the emitted CSS confirms that the inherited-color reset is only in the base layer and the primary utility refers to the white token. A live HTTP check confirms that the compiled CSS is served successfully and matches the worker's hashed precache. These are source/build/HTTP checks, not a new browser screenshot or physical-device visual verification.

## Navigation, chat history, sample budgets and onboarding update

Validated 28 November 2026 UTC (29 November in the user's time zone). The final backend suite passes **70 tests**, including newest-first/bounded account-owned assistant history in one shared temporary database, unauthenticated history denial, and preservation of active and deleted ordinary budget identities during confirmed demo seeding. **17 frontend tests** pass, including standards-based and iOS standalone-mode detection. TypeScript typechecking, production build, Python compilation, dependency check, CLI pyright (0 errors/warnings) and `git diff --check` pass. The latest static precache check validates **42 emitted assets**, including fonts, stylesheet and page chunks; worker syntax and no-placeholder checks pass.

A read-only independent reviewer traced the new navigation, history, demo and usage paths. Full visible destination names and honest offline-history hiding were corrected after that review. A browser pass then found and fixed a four-child/three-column quick-start layout mismatch and a URL-removal timing defect that prematurely closed the transaction shortcut. Manual Sync now was also corrected to fetch the server snapshot before flushing pending operations so a receiving device can pull changes without reloading.

The user requested mockups and reported a navigation defect, so a finite Playwright/Chromium harness rendered the built application with **synthetic-only temporary SQLite and test-only identity injection**. Only `/api/auth/me` was mocked; transaction, demo, analysis, history and sync routes ran against the isolated backend. No real account database or managed shared database was changed. Its nine interaction checks pass: six browser top destinations/no installed bubble; transaction shortcut; confirmed demo/Cancel/SAMPLE labels; real agent answer/saved history/reload/explicit rerun; history hiding offline; simulated installed menu without backdrop/scroll lock and Escape/outside/destination close plus Escape focus; browser navigation and no page overflow at 320, 360, 390, 768, 1024 and 1440px; receiving-browser manual snapshot refresh; no JavaScript page errors. The receipt is `docs/screenshots/pwa-navigation/checks.json` and eleven new UI captures are in that directory. They supersede the no-browser claim only for this update, not the older checkpoints.

The final confirmation-time demo guard rechecks browser connectivity and the persisted account outbox, including edits from another tab. The mockup harness was not an OAuth test, actual PWA installation, native binary/device test, receipt OCR test, LLM test or durable-storage verification. Managed PWA storage remains disabled while the separate explicit provisioning question is pending. Automatic publishing remains off; a saved checkpoint is not a published app.

## Full-suite, real-worker offline and managed durability verification

Validated 28 November 2026 UTC / 29 November local. The existing latest backend/frontend report was reviewed against a fresh full run before infrastructure changes: 70 backend and 17 frontend tests passed. A read-only independent reviewer confirmed the report counts and inspected account scoping, startup, sync and recovery portability; source review alone did not establish a live managed connection.

### Full suites and diagnostics

After adding four managed-TLS regressions, the full backend suite passed **74 tests in 8.99 seconds**. The full frontend suite passed **17 tests**, with zero failures or skipped tests. Backend output is retained in [`validation/backend-tests.txt`](validation/backend-tests.txt), frontend output in [`validation/frontend-tests.txt`](validation/frontend-tests.txt). The only pytest warning is the upstream Starlette TestClient use of AnyIO's deprecated `BlockingPortal` alias. No application failure was suppressed.

TypeScript checking, CLI Pyright (zero errors/warnings), Python compilation, dependency check, production Vite build, generated worker syntax and `git diff --check` passed. A Pyright union-type diagnostic in the new URL adapter was corrected by explicitly rejecting repeated/non-string TLS query options; its four targeted tests passed again. The generated precache matches all **42 emitted assets**, with no unresolved build placeholders. These suites use isolated SQLite and do not constitute full MySQL financial-API or real OAuth/browser-cookie end-to-end coverage.

### Managed database startup and restart

The user's explicit durable-storage request enabled `features.database:true` while preserving `server:true` and `publishing.auto_publish:false`. Runtime environment attachment was confirmed without printing the DSN. Initial startup exposed a real compatibility defect: the managed DSN encodes MySQL2-style `ssl={"rejectUnauthorized":true}`, while PyMySQL expects an SSL context. The adapter now removes only that encoded driver option and supplies `ssl.create_default_context()` with certificate and hostname verification enabled. Unsupported/insecure JSON options fail closed. TLS was not disabled as a workaround. Pool pre-ping, 240-second recycling and a 15-second pool timeout remain enabled.

A live managed connection succeeded against `8.0.11-TiDB-v8.5.3-serverless`; `Ssl_cipher` was nonempty. Additive startup created the account-scoped schema and existing schema metadata marker, without demo seeding or SQLite/legacy migration. Both internal and HTTPS Preview readiness returned HTTP 200; logged-out `/api/auth/me` reported `user:null` and `durable_storage:true`. The managed database had zero account, transaction and budget rows after validation.

One randomly named, explicitly synthetic `app_meta` marker was committed. The platform-managed development server was then replaced: process **34882 / generation 6** became **35575 / generation 7**. A new SQLAlchemy process read back the exact marker value after startup. Cleanup deleted only that exact synthetic key plus expected value, verified its absence, and left personal/legacy rows untouched. The receipt is [`validation/storage-checks.json`](validation/storage-checks.json); the narrowly scoped reproducible probe is `tools/verify_storage.py`. The staged SQLite file and a private integrity-checked recovery copy remain outside migration; the copy is outside Git and was not uploaded.

**This proves persistence across a genuine development-process restart, not a published-container redeploy or disaster recovery.** Project deployment status was `not_deployed`. A separate question requested permission to publish privately and perform a real redeploy; no approval was received during this run, so publication was not performed. Managed database storage is external to the container and intended to survive redeploys, but an actual published rollout is not represented as a completed test. Provider backup retention and restore procedures were not tested.

### Real service-worker and installation-flow checks

The live HTTPS Preview was inspected without any account/financial writes: application-owned manifest HTTP 200, correct icon response types, secure browser context, activated root-scope service worker controlling the page, and 42 cached assets. On Chrome 156 the app's genuine Add to home screen button was visible and clicked. Native browser confirmation and OS installation were not observed or accepted. This evidence is retained in [`validation/https-pwa-checks.json`](validation/https-pwa-checks.json).

A separate finite Playwright/Chromium harness used a disposable SQLite database, synthetic-only identity and the real production worker with service workers **allowed**. Only online `/api/auth/me` was mocked; offline auth was rejected, while financial/snapshot/sync routes used the real isolated backend. The receipt reports **17 PASS checks, 2 INFO platform caveats and no failures**:

| Runtime behavior | Evidence |
| --- | --- |
| Manifest and icons | Root scope/start URL, standalone display, no parse errors, actual 192×192 and 512×512 PNG dimensions |
| Registration/precache | Activated worker controls the page; root shell and all 42/42 exact hashed JS/CSS/font assets cached |
| Private/API boundaries | No API/OAuth/identity cache keys; direct financial fetch rejects offline; private deep navigation requires explicit cached-account continuation |
| Offline reload | `/transactions` returns cached shell; stylesheet, Inter font, JavaScript and lazy Transactions chunk served by the worker |
| Local persistence | A synthetic edit and its queued operation survive another offline reload |
| Reconnection | Exactly one successful real `POST /api/sync`; outbox clears, with one matching edited row and one applied receipt in temporary SQLite |
| iOS installation help | The Add to Home Screen instruction dialog opens under iPhone UA/viewport emulation; not a Safari/device install |

The complete receipt is [`validation/pwa-checks.json`](validation/pwa-checks.json), with repeat instructions and caveats in [`validation/pwa-test-notes.md`](validation/pwa-test-notes.md). Evidence captures are [`validation/pwa-offline-transactions.png`](validation/pwa-offline-transactions.png) and [`validation/pwa-install-ios-emulated.png`](validation/pwa-install-ios-emulated.png). The fixture/browser were terminated and the temporary database removed. No managed financial rows were used for these browser tests.

The automated origin was HTTP localhost, which Chromium treats as a secure context; it does not certify production TLS or cookie behavior. Its fresh incognito context reported `in-incognito` and emitted no native `beforeinstallprompt`, recorded as INFO rather than a false installation pass. The temporary fixture cookie is non-Secure; production cookie attributes were not replaced. These checks, plus the separate real HTTPS worker/button evidence, still do not establish a physical Android/iPhone install, native app binary, real OAuth session or published redeploy. This deliverable remains the PWA, distinct from the separate native Mobile project.

## Complete sample workspace and CIA-3 review — 29 November 2026

The full suites now pass **81 backend tests** and **20 frontend tests**. TypeScript, CLI Pyright (zero errors/warnings), compilation, dependency check, production build, worker syntax and Git whitespace checks pass. The generated current worker includes all **46 emitted hashed assets**. The earlier 42-asset offline/browser receipt remains evidence of its recorded build, not a newly rerun physical-install claim.

New coverage verifies recorded earnings/expenses/net flow with paise precision, negative net flow with a bank-balance caveat, and agreement between confirmed sample rows, dashboard totals and the same account's agent output. Two frontend source regressions cover confirmation/central pending-edit guards, synthetic/mixed-total copy and public preview independence from private financial APIs. A deterministic concurrent-first-gateway-login regression reproduces the duplicate-account race seen in the managed server log; the fix rolls back the competing insert and reads the already-created verified account without overwriting it. Tests remain isolated SQLite; no personal managed financial rows were inserted or reset by validation.

Overview now offers a direct confirmed Load sample workspace action. The existing seven-month salary/expense/budget seed is unchanged; sample data remains per-account and opt-in. The public landing adds arithmetically consistent fictional income, expenses, net flow and budget-left values without querying account financial data. Agent answers include recorded net flow, not an actual bank balance. The backend was restarted to the corrected source (managed process 38875, generation 8); its database-readiness HTTP endpoint returned 200 afterward.

CIA-3.pdf page 1 was reviewed directly along with the separate pasted proposal, with independent read-only source/rubric reviews. The current report and viva guide were refreshed to describe React/Vite, a custom deterministic workflow, Manus identity and managed MySQL storage accurately. They do not claim Next.js/LangGraph/Gemini/Firebase/Pandas are in the finished app or that all submission criteria/marks are guaranteed. The accessible GitHub link and academic identity fields remain outstanding.

### Current synthetic sample UI receipt

`tools/verify_sample.cjs` passed **23 focused browser checks**, zero failures, on the current production frontend build. The receipt is `docs/screenshots/cia3-demo/checks.json`. In addition to the empty account, explicit confirmation, Cancel behavior, real `/api/demo/reset` → `/api/sync` totals, responsive layouts, phone financial cards and grounded agent/tool trace, the harness deliberately delayed forwarding the sample-reset request by 6.5 seconds. While that real synthetic SQLite API call was pending, confirmation dismissed immediately, navigation to Transactions and back worked, progress remained visible and one confirmed click produced exactly one server request. It then completed normally. Income/expense/net/budget-left are respectively ₹65,000 / ₹28,469 / ₹36,531 / ₹7,531 for the clean November fixture. This is a controlled UI-delay reproduction, not a measurement of production managed-database latency.

Only online `GET /api/auth/me` is mocked to establish the test-only identity. Financial, sync and agent APIs are not mocked. The fixture uses an explicit unique temporary SQLite file and test-only project/JWT secret; its process/browser are terminated and its database removed. Service workers are blocked in this focused online harness. This result does not supersede the separate prior real-worker offline evidence or prove a physical install, actual production OAuth flow, shared-MySQL concurrency beyond its recorded checks, or published redeploy. Managed backend HTTP readiness returned 200 after the current supported restart.
