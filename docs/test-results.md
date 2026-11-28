# Spendwise 2 validation evidence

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
