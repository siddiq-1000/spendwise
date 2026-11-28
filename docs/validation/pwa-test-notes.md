# Spendwise PWA validation

## Re-run

From the repository root, run the finite validation against the current production build:

```bash
PLAYWRIGHT_MODULE_PATH=/tmp/spendwise-visual-tools \
PWA_CHROMIUM_PATH=/usr/bin/chromium \
node tools/verify_pwa.cjs
```

Set `PWA_PYTHON` to a Python interpreter with the project dependencies if `.venv/bin/python` is unavailable. `PWA_ARTIFACT_DIR` can redirect the JSON and screenshots. The harness expects the existing `web/dist` output; it does not build or edit the app. It starts its own loopback FastAPI fixture with a unique, explicitly selected temporary SQLite file, allows service workers, and terminates the browser and fixture in `finally`.

## Latest result

The receipt [`pwa-checks.json`](pwa-checks.json) records **PASS** for the run completed on 2026-11-28 UTC with Chromium 156.0.8078.73. The production manifest was fetched, Chromium reported no manifest parse errors, and both PNG icons were verified as valid 192×192 and 512×512 images. The live worker activated at `/`, controlled the page, cached the shell, and held all **42 of 42** hashed JS/CSS/font assets from the Vite manifest. No API, OAuth, or identity URLs were present in CacheStorage keys.

The browser loaded synthetic sample data from the real `/api/sync` endpoint against the temporary SQLite fixture. With the network disabled, direct financial API fetch failed, a private deep reload showed the access gate until explicit offline continuation, and an edited transaction plus its queued operation survived another offline reload. The app shell, CSS, Inter font, and Transactions lazy chunk were observed as service-worker responses. On reconnect the browser sent exactly one successful `POST /api/sync`; the local queue cleared, and the fixture database contained exactly one matching edited transaction and one applied sync receipt.

The receipt also records the iOS Add to Home Screen help dialog exercised under an iPhone Safari user-agent/viewport emulation. Screenshots: [offline transaction ledger](pwa-offline-transactions.png) and [iOS install instructions emulation](pwa-install-ios-emulated.png).

## Installation and environment caveats

This was an isolated `http://localhost` run. Chromium treats loopback localhost as a secure context, but this does not validate the published HTTPS origin, deployment TLS, or production cookie attributes. The temporary synthetic session cookie is intentionally test-only and non-Secure because Chromium did not retain a Secure cookie on this HTTP origin; the project’s real secure-cookie policy was not evaluated. Only online `GET /api/auth/me` was fulfilled by the Playwright route. Its offline request was aborted/rejected; financial, snapshot, logout, and sync endpoints were left on the real fixture backend.

Chromium's `Page.getAppManifest` returned the expected manifest with no parse errors. `Page.getInstallabilityErrors` reported `in-incognito` for this isolated browser context, and headless Chromium did not emit a native `beforeinstallprompt` event. Therefore no native prompt or OS installation is claimed. The iOS dialog check covers only the app's Safari instructions in a Chromium emulation, not Safari or a device installation. These platform limitations are included as INFO evidence in the JSON rather than represented as successful native installation.
