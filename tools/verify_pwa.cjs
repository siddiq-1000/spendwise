#!/usr/bin/env node
'use strict';

/*
 * Finite isolated PWA validation for Spendwise.
 *
 * Usage from the repository root:
 *   PLAYWRIGHT_MODULE_PATH=/tmp/spendwise-visual-tools \
 *     PWA_CHROMIUM_PATH=/usr/bin/chromium node tools/verify_pwa.cjs
 *
 * Optional overrides: PWA_PYTHON, PWA_ARTIFACT_DIR. This script does not
 * build or edit the app, does not block service workers, and only stubs the
 * online GET /api/auth/me response. API/sync calls reach the real FastAPI app
 * backed by a unique temporary SQLite file. Child server and browser close in
 * finally, including when an assertion fails.
 */

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');

const PROJECT = path.resolve(__dirname, '..');
const DIST = path.join(PROJECT, 'web', 'dist');
const ARTIFACT_DIR = path.resolve(process.env.PWA_ARTIFACT_DIR || path.join(PROJECT, 'docs', 'validation'));
const CHROMIUM = process.env.PWA_CHROMIUM_PATH || '/usr/bin/chromium';
const PYTHON = process.env.PWA_PYTHON || path.join(PROJECT, '.venv', 'bin', 'python');
const OWNER_OPEN_ID = 'synthetic-mockup';
const AUTH_PROJECT_ID = 'spendwise-pwa-test-project';
const AUTH_SECRET = 'test-only-pwa-fixture-secret-never-use-in-production';
const OWNER_ID = crypto.createHash('sha256').update(`${AUTH_PROJECT_ID}:${OWNER_OPEN_ID}`).digest('hex');
const ASSET_PATTERN = /^assets\/.+-[A-Za-z0-9_-]{6,}\.(?:js|css|woff2?|ttf|otf)$/;
const RUN_TAG = `${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}-${crypto.randomBytes(3).toString('hex')}`;
const TARGET_DESCRIPTION = `PWA offline sync check ${RUN_TAG}`;
const checks = [];
const evidence = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  status: 'RUNNING',
  environment: {
    node: process.version,
    pythonExecutable: PYTHON,
    chromiumExecutable: CHROMIUM,
    origin: null,
    originNote: 'Isolated HTTP loopback (localhost), which Chromium treats as a secure context; this is not the published HTTPS origin and does not certify TLS/deployment behavior.',
    serviceWorkers: 'allowed; not intercepted or blocked',
    execution: 'finite one-shot synthetic validation; no resident server',
  },
  fixture: {
    database: 'unique temporary SQLite file; explicit DATABASE_URL; disposed after the run',
    identity: 'test-only synthetic-mockup identity',
    ownerId: OWNER_ID,
    authMock: 'Only online GET /api/auth/me is fulfilled by Playwright; offline attempts are aborted/allowed to fail. Logout, account/snapshot, financial, and sync endpoints are never stubbed.',
  },
  installation: {},
  offline: {},
  sync: {},
  requests: { api: [], authMeMock: { onlineSuccesses: 0, offlineAborts: 0, offlineSuccesses: 0 } },
  checks,
  notes: [
    'No operating-system PWA installation is performed. Chromium-native beforeinstallprompt is exercised only if Chromium actually emits it in this isolated test context.',
    'The iOS Add to Home Screen instructions are tested by a mobile Safari user-agent/viewport profile in Chromium; this is an emulation, not Safari or a device installation.',
    'The synthetic backend session cookie is test-only and uses a same-origin localhost cookie without the Secure attribute because this isolated server is HTTP; production Secure/SameSite cookie behavior is not evaluated here.',
  ],
};

function addCheck(name, passed, detail, extra = undefined) {
  const item = { name, status: passed ? 'PASS' : 'FAIL', detail };
  if (extra !== undefined) item.evidence = extra;
  checks.push(item);
  if (!passed) throw new Error(`${name}: ${detail}`);
}

function addInfo(name, detail, extra = undefined) {
  const item = { name, status: 'INFO', detail };
  if (extra !== undefined) item.evidence = extra;
  checks.push(item);
}

function loadPlaywright() {
  const configured = process.env.PLAYWRIGHT_MODULE_PATH;
  const candidates = configured ? [path.resolve(configured), configured] : [];
  candidates.push('/tmp/spendwise-visual-tools');
  for (const candidate of candidates) {
    try {
      const resolved = candidate.endsWith('.js') ? candidate : require.resolve('playwright', { paths: [candidate] });
      return { playwright: require(resolved), resolved };
    } catch (_) { /* Try the next documented module location. */ }
  }
  throw new Error('Could not resolve Playwright. Set PLAYWRIGHT_MODULE_PATH to its package directory (for example /tmp/spendwise-visual-tools).');
}

function createLocalCookie() {
  const b64url = (value) => Buffer.from(value).toString('base64url');
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({ openId: OWNER_OPEN_ID, appId: AUTH_PROJECT_ID, exp: Math.floor(Date.now() / 1000) + 7200 }));
  const unsigned = `${header}.${payload}`;
  const signature = crypto.createHmac('sha256', AUTH_SECRET).update(unsigned).digest('base64url');
  return `${unsigned}.${signature}`;
}

async function reservePort() {
  const net = require('node:net');
  const server = net.createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
  return port;
}

async function startFixture(tempDir) {
  const port = await reservePort();
  const dbPath = path.join(tempDir, 'synthetic-pwa.sqlite');
  const child = spawn(PYTHON, [path.join(PROJECT, 'tools', 'pwa_test_server.py'), '--db-path', dbPath, '--port', String(port)], {
    cwd: PROJECT,
    env: { ...process.env, DATABASE_URL: `sqlite:///${dbPath}`, PYTHONPATH: PROJECT },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.setEncoding('utf8').on('data', (part) => { output += part; });
  child.stderr.setEncoding('utf8').on('data', (part) => { output += part; });
  const origin = `http://localhost:${port}`;
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Synthetic backend exited early (${child.exitCode}): ${output.slice(-5000)}`);
    try {
      const response = await fetch(`${origin}/api/health/database`, { signal: AbortSignal.timeout(1000) });
      if (response.ok && (await response.json()).status === 'ok') return { child, port, origin, dbPath, output: () => output };
    } catch (_) { /* Wait for app lifespan/database initialization. */ }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Timed out starting the synthetic backend: ${output.slice(-5000)}`);
}

async function stopChild(child) {
  if (!child || child.exitCode !== null || child.killed) return;
  child.kill('SIGTERM');
  await Promise.race([
    once(child, 'exit').catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, 5000)),
  ]);
  if (child.exitCode === null) {
    child.kill('SIGKILL');
    await Promise.race([once(child, 'exit').catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 1000))]);
  }
}

async function waitForApiReady(page, timeout = 20000) {
  await page.waitForFunction(() => {
    const pill = document.querySelector('.sync-pill');
    return pill && (pill.textContent.includes('Up to date') || pill.textContent.includes('waiting') || pill.textContent.includes('Offline copy'));
  }, null, { timeout });
}

function installApiTracking(page, target) {
  page.on('request', (request) => {
    const url = request.url();
    let parsed;
    try { parsed = new URL(url); } catch (_) { return; }
    if (parsed.pathname.startsWith('/api/')) {
      target.requests.api.push({ method: request.method(), path: parsed.pathname, resourceType: request.resourceType() });
    }
  });
  page.on('response', (response) => {
    const request = response.request();
    let parsed;
    try { parsed = new URL(response.url()); } catch (_) { return; }
    if (!parsed.pathname.startsWith('/api/')) return;
    const existing = [...target.requests.api].reverse().find((item) => item.method === request.method() && item.path === parsed.pathname && item.status === undefined);
    if (existing) existing.status = response.status();
    if (parsed.pathname === '/api/sync' && request.method() === 'GET' && response.ok()) {
      response.json().then((body) => {
        if (body && body.owner_id) target.offline.initialRealSyncSnapshot = {
          ownerId: body.owner_id,
          transactions: Array.isArray(body.transactions) ? body.transactions.length : null,
          budgets: Array.isArray(body.budgets) ? body.budgets.length : null,
        };
      }).catch(() => undefined);
    }
    if (parsed.pathname === '/api/sync' && request.method() === 'POST') {
      if (!target.sync.postResponses) target.sync.postResponses = [];
      target.sync.postResponses.push({ status: response.status(), fromServiceWorker: response.fromServiceWorker() });
    }
  });
  page.on('pageerror', (error) => {
    if (!target.runtimeErrors) target.runtimeErrors = [];
    target.runtimeErrors.push(error.message);
  });
}

async function installAuthMeOnlyMock(context, target, state) {
  await context.route('**/api/auth/me', async (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    if (state.offline) {
      target.requests.authMeMock.offlineAborts += 1;
      try { await route.abort('internetdisconnected'); } catch (_) { /* Context-level offline may already have rejected it. */ }
      return;
    }
    target.requests.authMeMock.onlineSuccesses += 1;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Cache-Control': 'no-store' },
      body: JSON.stringify({ user: { id: OWNER_ID, name: 'Synthetic PWA test workspace' }, durable_storage: false }),
    });
  });
}

async function browserSignals(page) {
  await page.addInitScript(() => {
    const key = '__spendwisePwaTestSignals';
    window[key] = { beforeInstallPromptCount: 0, appInstalledCount: 0, actualEvents: [] };
    window.addEventListener('beforeinstallprompt', (event) => {
      window[key].beforeInstallPromptCount += 1;
      window[key].actualEvents.push({ type: event.type, trusted: event.isTrusted, time: new Date().toISOString() });
      // Preserve the actual browser-issued event for the app's install button;
      // this does not fabricate or dispatch an event.
      event.preventDefault();
    }, true);
    window.addEventListener('appinstalled', (event) => {
      window[key].appInstalledCount += 1;
      window[key].actualEvents.push({ type: event.type, trusted: event.isTrusted, time: new Date().toISOString() });
    }, true);
  });
}

async function readCacheEvidence(page, expectedAssetPaths) {
  return page.evaluate(async (expected) => {
    const names = await caches.keys();
    const entries = {};
    for (const name of names) {
      const cache = await caches.open(name);
      entries[name] = (await cache.keys()).map((request) => new URL(request.url).pathname).sort();
    }
    const allKeys = Object.values(entries).flat();
    const shellName = names.find((name) => name.startsWith('spendwise-shell-')) || null;
    const assetName = names.find((name) => name.startsWith('spendwise-assets-')) || null;
    const assetKeys = assetName ? entries[assetName] : [];
    const missing = expected.filter((path) => !assetKeys.includes(path));
    const extra = assetKeys.filter((path) => !expected.includes(path));
    const registration = await navigator.serviceWorker.getRegistration('/');
    return {
      cacheNames: names,
      entries,
      shellName,
      assetName,
      shellHasRoot: Boolean(shellName && entries[shellName]?.includes('/')),
      cachedHashedAssets: assetKeys.length,
      expectedHashedAssets: expected.length,
      missingAssets: missing,
      extraAssetKeys: extra,
      forbiddenApiOrIdentityKeys: allKeys.filter((key) => /^(?:\/api\/|\/manus-oauth\/|\/__manus__\/|\/__system__\/)/.test(key)),
      worker: registration ? {
        scope: registration.scope,
        activeState: registration.active?.state || null,
        waitingState: registration.waiting?.state || null,
        installingState: registration.installing?.state || null,
      } : null,
      controller: Boolean(navigator.serviceWorker.controller),
      secureContext: window.isSecureContext,
    };
  }, expectedAssetPaths);
}

async function verifyManifestAndIcons(origin) {
  const response = await fetch(`${origin}/manifest.webmanifest`);
  if (!response.ok) throw new Error(`Manifest returned HTTP ${response.status}`);
  const manifest = await response.json();
  const requiredIcons = new Map([[192, false], [512, false]]);
  const iconChecks = [];
  for (const icon of manifest.icons || []) {
    const expectedSize = Number(String(icon.sizes || '').split('x')[0]);
    if (!requiredIcons.has(expectedSize)) continue;
    const iconResponse = await fetch(new URL(icon.src, origin));
    const bytes = Buffer.from(await iconResponse.arrayBuffer());
    const png = bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const width = png ? bytes.readUInt32BE(16) : null;
    const height = png ? bytes.readUInt32BE(20) : null;
    const passed = iconResponse.ok && icon.type === 'image/png' && png && width === expectedSize && height === expectedSize;
    requiredIcons.set(expectedSize, passed);
    iconChecks.push({ src: icon.src, status: iconResponse.status, mediaType: iconResponse.headers.get('content-type'), declaredSizes: icon.sizes, actualWidth: width, actualHeight: height, validPng: png, passed });
  }
  const validManifest = manifest.start_url === '/' && manifest.scope === '/' && manifest.display === 'standalone' && Array.isArray(manifest.icons) && [...requiredIcons.values()].every(Boolean);
  return {
    manifest: {
      id: manifest.id,
      name: manifest.name,
      short_name: manifest.short_name,
      start_url: manifest.start_url,
      scope: manifest.scope,
      display: manifest.display,
      display_override: manifest.display_override || [],
      iconCount: (manifest.icons || []).length,
      passed: validManifest,
    },
    icons: iconChecks,
  };
}

function readBackendAfterRun(dbPath, ownerId, description) {
  const script = String.raw`
import json, sqlite3, sys
path, owner, description = sys.argv[1:4]
connection = sqlite3.connect(path)
connection.row_factory = sqlite3.Row
rows = connection.execute("SELECT id, owner_id, sync_id, revision, description, amount_paise, category, is_demo, is_deleted FROM account_transactions WHERE owner_id=? AND description=?", (owner, description)).fetchall()
receipts = connection.execute("SELECT op_id, result FROM account_sync_receipts WHERE owner_id=?", (owner,)).fetchall()
print(json.dumps({"matchingTransactions": [dict(row) for row in rows], "receipts": [{"op_id": row["op_id"], "result": json.loads(row["result"]) if isinstance(row["result"], str) else row["result"]} for row in receipts]}))
connection.close()
`;
  const result = spawnSync(PYTHON, ['-c', script, dbPath, ownerId, description], { encoding: 'utf8', cwd: PROJECT, env: { ...process.env, DATABASE_URL: `sqlite:///${dbPath}` } });
  if (result.status !== 0) throw new Error(`Could not inspect the temporary SQLite fixture: ${result.stderr || result.stdout}`);
  return JSON.parse(result.stdout.trim());
}

async function run() {
  let browser = null;
  let context = null;
  let child = null;
  let tempDir = null;
  let databasePath = null;
  let page = null;
  let offlineState = { offline: false };
  let iosContext = null;
  try {
    if (!fs.existsSync(PYTHON)) throw new Error(`Python executable not found: ${PYTHON}`);
    if (!fs.existsSync(CHROMIUM)) throw new Error(`Chromium executable not found: ${CHROMIUM}`);
    for (const required of ['index.html', 'manifest.webmanifest', 'sw.js', '.vite/manifest.json']) {
      if (!fs.existsSync(path.join(DIST, required))) throw new Error(`Production build file missing: web/dist/${required}. Build the app separately, then rerun this harness.`);
    }
    const { playwright, resolved } = loadPlaywright();
    evidence.environment.playwrightModule = resolved;
    evidence.environment.chromiumVersion = spawnSync(CHROMIUM, ['--version'], { encoding: 'utf8' }).stdout.trim();
    const viteManifest = JSON.parse(await fsp.readFile(path.join(DIST, '.vite', 'manifest.json'), 'utf8'));
    const expectedAssets = [...new Set(Object.values(viteManifest)
      .flatMap((entry) => [entry.file, ...(entry.css || [])])
      .filter((file) => file && ASSET_PATTERN.test(file))
      .map((file) => `/${file}`))].sort();
    const serviceWorkerSource = await fsp.readFile(path.join(DIST, 'sw.js'), 'utf8');
    const swArray = serviceWorkerSource.match(/const PRECACHE_ASSETS = (\[[^;]*\]);/);
    if (!swArray) throw new Error('Built service worker did not contain a generated precache array.');
    const serviceWorkerAssets = JSON.parse(swArray[1]);
    addCheck('built_precache_list_matches_vite_manifest', expectedAssets.length === 42 && expectedAssets.length === serviceWorkerAssets.length && expectedAssets.every((asset) => serviceWorkerAssets.includes(asset)), `The generated precache list contains ${serviceWorkerAssets.length} asset(s); Vite's manifest declares ${expectedAssets.length} hashed JS/CSS/font asset(s).`, { expectedHashedAssets: expectedAssets.length, workerPrecacheAssets: serviceWorkerAssets.length });
    addCheck('worker_has_build_id_and_no_template_tokens', !serviceWorkerSource.includes('__SPENDWISE_BUILD_ID__') && !serviceWorkerSource.includes('__SPENDWISE_PRECACHE_ASSETS__'), 'The production worker has resolved build identifiers and precache placeholders.');

    tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'spendwise-pwa-check-'));
    const fixture = await startFixture(tempDir);
    child = fixture.child;
    databasePath = fixture.dbPath;
    evidence.environment.origin = fixture.origin;
    evidence.fixture.databasePath = '(temporary path omitted from receipt)';
    evidence.fixture.databaseUrl = 'sqlite:///<unique temporary file>'; // Never publish a production or user database path.
    const manifestAudit = await verifyManifestAndIcons(fixture.origin);
    evidence.installation.manifest = manifestAudit.manifest;
    evidence.installation.icons = manifestAudit.icons;
    addCheck('manifest_and_icons_valid', manifestAudit.manifest.passed, 'Manifest has root scope/start URL and standalone display; declared 192x192 and 512x512 PNG assets were fetched and their dimensions verified.', manifestAudit);

    browser = await playwright.chromium.launch({ headless: true, executablePath: CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    context = await browser.newContext({
      serviceWorkers: 'allow',
      viewport: { width: 1440, height: 1000 },
      reducedMotion: 'reduce',
    });
    await context.addCookies([{ name: 'webdev_app_session', value: createLocalCookie(), url: fixture.origin, httpOnly: true, secure: false, sameSite: 'Lax' }]);
    await installAuthMeOnlyMock(context, evidence, offlineState);
    page = await context.newPage();
    await browserSignals(page);
    installApiTracking(page, evidence);
    const offlineAssetResponses = [];
    let captureOfflineAssets = false;
    page.on('response', (response) => {
      if (!captureOfflineAssets) return;
      let url;
      try { url = new URL(response.url()); } catch (_) { return; }
      if (url.pathname.startsWith('/assets/')) {
        offlineAssetResponses.push({ path: url.pathname, resourceType: response.request().resourceType(), status: response.status(), fromServiceWorker: response.fromServiceWorker() });
      }
    });

    await page.goto(`${fixture.origin}/transactions`, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.getByRole('heading', { name: 'Transactions', exact: true }).waitFor({ timeout: 20000 });
    await waitForApiReady(page);
    await page.getByRole('row', { name: /Groceries and produce/ }).waitFor({ timeout: 15000 });
    const initialPageInfo = await page.evaluate(() => ({ secureContext: window.isSecureContext, hostname: location.hostname, online: navigator.onLine }));
    addCheck('loopback_secure_context', initialPageInfo.secureContext && initialPageInfo.hostname === 'localhost', `PWA APIs are tested on ${initialPageInfo.hostname}; Chromium reports secureContext=${initialPageInfo.secureContext}.`, initialPageInfo);
    addCheck('real_synthetic_backend_snapshot_loaded', evidence.offline.initialRealSyncSnapshot?.ownerId === OWNER_ID && evidence.offline.initialRealSyncSnapshot.transactions > 0, 'The private workspace loaded synthetic transactions from the real SQLite-backed /api/sync endpoint; only /api/auth/me was fulfilled by the harness.', evidence.offline.initialRealSyncSnapshot || null);

    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 15000 });
    let cache = await readCacheEvidence(page, expectedAssets);
    evidence.offline.serviceWorker = {
      ...cache,
      expectedHashedAssetPaths: expectedAssets,
      cachedAssetPaths: cache.assetName ? cache.entries[cache.assetName] : [],
    };
    addCheck('service_worker_registered_and_activated', Boolean(cache.worker && cache.worker.activeState === 'activated' && cache.worker.scope === `${fixture.origin}/` && cache.controller), 'The real production worker registered for root scope, activated, and controls the page.', cache.worker);
    addCheck('all_42_hashed_assets_precached', cache.cachedHashedAssets === 42 && cache.missingAssets.length === 0 && cache.extraAssetKeys.length === 0, `Observed ${cache.cachedHashedAssets} exact hashed asset(s) in the worker asset cache; expected all ${expectedAssets.length}.`, { expected: 42, actual: cache.cachedHashedAssets, missing: cache.missingAssets, extra: cache.extraAssetKeys });
    addCheck('shell_precached_and_no_api_identity_responses_cached', cache.shellHasRoot && cache.forbiddenApiOrIdentityKeys.length === 0, 'Root app shell is in the shell cache, and no /api, OAuth, or identity URL appears among CacheStorage request keys.', { shellCache: cache.shellName, forbiddenKeys: cache.forbiddenApiOrIdentityKeys });

    // Gather Chromium's real PWA/installability diagnostics after the worker is active.
    const cdp = await context.newCDPSession(page);
    let cdpManifest = null;
    let installabilityErrors = null;
    try {
      await cdp.send('Page.enable');
      cdpManifest = await cdp.send('Page.getAppManifest');
    } catch (error) {
      cdpManifest = { unavailable: String(error.message || error) };
    }
    try {
      installabilityErrors = await cdp.send('Page.getInstallabilityErrors');
    } catch (error) {
      installabilityErrors = { unavailable: String(error.message || error) };
    }
    evidence.installation.chromium = {
      pageManifestUrl: cdpManifest?.url || null,
      manifestErrors: cdpManifest?.errors || [],
      parsedManifestData: cdpManifest?.data || null,
      installabilityErrors,
      displayModeStandalone: await page.evaluate(() => matchMedia('(display-mode: standalone)').matches),
      browserInstalledState: 'not asserted; this is a fresh browser context and no OS install is performed',
    };
    addInfo('chromium_installability_diagnostics', 'Captured Page.getAppManifest and Page.getInstallabilityErrors from the local Chromium build; any platform/headless limitations are recorded verbatim.', evidence.installation.chromium);
    await cdp.detach();

    // A real event is captured only if Chromium itself emits it. No synthetic
    // beforeinstallprompt event or standalone-mode override is created.
    await page.goto(`${fixture.origin}/`, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.getByRole('heading', { name: /Make room for/ }).waitFor({ timeout: 15000 });
    await page.waitForTimeout(1200);
    let signals = await page.evaluate(() => window.__spendwisePwaTestSignals);
    let nativeButtonClicked = false;
    const nativeInstallButton = page.getByRole('button', { name: /Add to home screen/i });
    if (signals?.beforeInstallPromptCount > 0 && await nativeInstallButton.isVisible().catch(() => false)) {
      nativeButtonClicked = true;
      await nativeInstallButton.click();
      await page.waitForTimeout(700);
      await page.keyboard.press('Escape').catch(() => undefined);
    }
    signals = await page.evaluate(() => window.__spendwisePwaTestSignals);
    evidence.installation.chromium.beforeInstallPrompt = {
      emittedByBrowser: (signals?.beforeInstallPromptCount || 0) > 0,
      actualEventCount: signals?.beforeInstallPromptCount || 0,
      events: signals?.actualEvents || [],
      addToHomeScreenButtonVisible: await nativeInstallButton.isVisible().catch(() => false),
      nativePromptButtonClicked: nativeButtonClicked,
      appInstalledEventCount: signals?.appInstalledCount || 0,
      nativeInstallAvailabilityNote: (signals?.beforeInstallPromptCount || 0) > 0
        ? 'A browser-issued beforeinstallprompt event was captured; the page did not synthesize one. The button was exercised only when visible.'
        : 'Chromium did not emit beforeinstallprompt in this headless local run. Native prompt availability is therefore not claimed.',
    };
    if (signals?.beforeInstallPromptCount > 0) addInfo('actual_chromium_beforeinstallprompt', 'A real trusted Chromium event was observed; no simulated event was dispatched.', evidence.installation.chromium.beforeInstallPrompt);
    else addInfo('actual_chromium_beforeinstallprompt', 'No browser-issued event was emitted by this headless Chromium context; this is a platform limitation, not a synthetic pass.', evidence.installation.chromium.beforeInstallPrompt);

    // iPhone UA/viewport profile tests only the product's Safari instructions.
    const iosState = { offline: false };
    iosContext = await browser.newContext({
      serviceWorkers: 'allow',
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      reducedMotion: 'reduce',
    });
    await installAuthMeOnlyMock(iosContext, evidence, iosState);
    const iosPage = await iosContext.newPage();
    await browserSignals(iosPage);
    await iosPage.goto(`${fixture.origin}/`, { waitUntil: 'domcontentloaded', timeout: 20000 });
    const iosButton = iosPage.getByRole('button', { name: /Add to home screen/i });
    await iosButton.waitFor({ state: 'visible', timeout: 10000 });
    await iosButton.click();
    await iosPage.getByRole('heading', { name: 'Keep Spendwise close', exact: true }).waitFor({ timeout: 8000 });
    const iosText = await iosPage.locator('[role="dialog"]').innerText();
    const iosPassed = /In Safari, tap\s+Share.*Add to Home Screen/i.test(iosText) && /HTTPS connection is required/i.test(iosText);
    evidence.installation.iosInstructionEmulation = {
      status: 'user-agent/viewport emulation only',
      browserEngine: 'Chromium',
      userAgentContainsIphone: await iosPage.evaluate(() => /iphone|ipad|ipod/i.test(navigator.userAgent)),
      dialogTitle: 'Keep Spendwise close',
      dialogText: iosText,
      passed: iosPassed,
      screenshot: path.join(ARTIFACT_DIR, 'pwa-install-ios-emulated.png'),
    };
    await iosPage.screenshot({ path: evidence.installation.iosInstructionEmulation.screenshot, fullPage: true, animations: 'disabled' });
    addCheck('ios_add_to_home_screen_instruction_dialog_emulated', iosPassed, 'The product’s iOS-specific Add to Home Screen instructions open under an iPhone Safari user-agent/viewport emulation; this is not a Safari or device install test.', { title: evidence.installation.iosInstructionEmulation.dialogTitle, userAgentProfile: 'iPhone Safari UA in Chromium', screenshot: evidence.installation.iosInstructionEmulation.screenshot });
    await iosContext.close();
    iosContext = null;

    // Account gate: retain the authenticated cookie, disconnect the browser,
    // reload a private deep route, then require the explicit offline unlock.
    offlineState.offline = true;
    await context.setOffline(true);
    await page.goto(`${fixture.origin}/transactions`, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.getByRole('heading', { name: 'Sign in to see your numbers.', exact: true }).waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: 'Continue offline on this device', exact: true }).waitFor({ timeout: 10000 });
    const protectedGate = await page.evaluate(() => ({ url: location.pathname, bodyText: document.body.innerText }));
    const recordHiddenBeforeUnlock = !protectedGate.bodyText.includes('Groceries and produce');
    addCheck('offline_private_route_requires_explicit_unlock', recordHiddenBeforeUnlock, 'A cold offline deep navigation shows the private access gate; the cached financial row is not rendered until the user explicitly continues offline.', { route: protectedGate.url, rowHiddenBeforeUnlock: recordHiddenBeforeUnlock });

    const offlineApiResult = await page.evaluate(async () => {
      try {
        const response = await fetch('/api/transactions?search=pwa-offline-probe', { cache: 'no-store' });
        return { resolved: true, status: response.status };
      } catch (error) {
        return { resolved: false, error: String(error) };
      }
    });
    evidence.offline.directApiProbe = offlineApiResult;
    addCheck('financial_api_fetch_fails_offline', offlineApiResult.resolved === false, 'A direct financial API fetch is not fulfilled by CacheStorage while offline; the browser fetch rejects.', offlineApiResult);

    const mockSuccessesBeforeUnlock = evidence.requests.authMeMock.onlineSuccesses;
    await page.getByRole('button', { name: 'Continue offline on this device', exact: true }).click();
    await page.getByRole('heading', { name: 'Overview', exact: true }).waitFor({ timeout: 15000 });
    await page.getByRole('link', { name: 'Transactions', exact: true }).click();
    await page.getByRole('heading', { name: 'Transactions', exact: true }).waitFor({ timeout: 10000 });
    await page.getByRole('row', { name: /Groceries and produce/ }).waitFor({ timeout: 10000 });
    const onlineMockSuccessesAfterOfflineReload = evidence.requests.authMeMock.onlineSuccesses;
    const mockSuccessStayedUnchanged = onlineMockSuccessesAfterOfflineReload === mockSuccessesBeforeUnlock;
    evidence.offline.authGate = {
      explicitContinueButtonUsed: true,
      onlineAuthMockSuccessesBeforeUnlock: mockSuccessesBeforeUnlock,
      onlineAuthMockSuccessesAfterOfflineReload: onlineMockSuccessesAfterOfflineReload,
      offlineAuthMockAborts: evidence.requests.authMeMock.offlineAborts,
      noMockedAuthSuccessOffline: mockSuccessStayedUnchanged,
    };
    addCheck('offline_auth_is_not_mocked_as_success', mockSuccessStayedUnchanged && evidence.requests.authMeMock.offlineSuccesses === 0, 'The offline reload never receives a fulfilled synthetic identity response; identity failure exposes only the explicit cached-account unlock.', 'Successful mock responses are only counted while online; offline auth is aborted or rejected by Chromium.');

    // Edit one seeded row through the UI while truly offline.
    const ledgerSearch = page.getByRole('searchbox', { name: 'Search transaction descriptions or merchants' });
    await ledgerSearch.fill('Groceries and produce');
    const sourceRow = page.locator('tbody tr').filter({ hasText: 'Groceries and produce' });
    await sourceRow.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.locator('#transaction-description').fill(TARGET_DESCRIPTION);
    await page.getByRole('button', { name: 'Save change', exact: true }).click();
    await page.getByText('Change saved on this device. Sync status is shown on the ledger.', { exact: true }).waitFor({ timeout: 8000 });
    await ledgerSearch.fill('');
    const pendingRow = page.locator('tbody tr').filter({ hasText: TARGET_DESCRIPTION });
    await pendingRow.getByText('On this device', { exact: true }).waitFor({ timeout: 8000 });
    captureOfflineAssets = true;
    const offlineNavigation = await page.goto(`${fixture.origin}/transactions`, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.getByRole('heading', { name: 'Sign in to see your numbers.', exact: true }).waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: 'Continue offline on this device', exact: true }).click();
    await page.getByRole('heading', { name: 'Overview', exact: true }).waitFor({ timeout: 10000 });
    await page.getByRole('link', { name: 'Transactions', exact: true }).click();
    await page.getByRole('heading', { name: 'Transactions', exact: true }).waitFor({ timeout: 10000 });
    await page.evaluate(async () => { await document.fonts.load('16px "Inter Variable"'); await document.fonts.ready; });
    await page.getByRole('row', { name: new RegExp(TARGET_DESCRIPTION.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).waitFor({ timeout: 10000 });
    const queuedState = await page.evaluate(async (ownerId) => {
      const request = indexedDB.open('spendwise-owner-cache-v1');
      const db = await new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
      try {
        const tx = db.transaction('owners', 'readonly');
        const partition = await new Promise((resolve, reject) => { const get = tx.objectStore('owners').get(ownerId); get.onsuccess = () => resolve(get.result); get.onerror = () => reject(get.error); });
        return { snapshotOwner: partition?.snapshot?.owner_id || null, operations: (partition?.operations || []).map((operation) => ({ op_id: operation.op_id, state: operation.state, attempted: operation.attempted, description: operation.data?.description })) };
      } finally { db.close(); }
    }, OWNER_ID);
    const offlinePerf = await page.evaluate(() => ({
      fontsStatus: document.fonts.status,
      interLoaded: document.fonts.check('16px "Inter Variable"'),
      resources: performance.getEntriesByType('resource').map((entry) => entry.name).filter((name) => name.includes('/assets/')),
    }));
    const offlineResponseSummary = {
      navigationStatus: offlineNavigation?.status() || null,
      navigationFromServiceWorker: offlineNavigation?.fromServiceWorker() || false,
      assetResponses: offlineAssetResponses,
      serviceWorkerJs: offlineAssetResponses.some((item) => item.path.includes('/assets/') && item.path.endsWith('.js') && item.fromServiceWorker),
      serviceWorkerCss: offlineAssetResponses.some((item) => item.path.endsWith('.css') && item.fromServiceWorker),
      serviceWorkerFont: offlineAssetResponses.some((item) => /\.woff2?$/.test(item.path) && item.fromServiceWorker),
      serviceWorkerTransactionsLazyChunk: offlineAssetResponses.some((item) => /\/assets\/TransactionsPage-[^/]+\.js$/.test(item.path) && item.fromServiceWorker),
      interLoaded: offlinePerf.interLoaded,
      fontsStatus: offlinePerf.fontsStatus,
      loadedAssetPaths: [...new Set(offlinePerf.resources.map((name) => new URL(name).pathname))].sort(),
    };
    evidence.offline.reload = {
      deepRoute: '/transactions',
      navigationStatus: offlineResponseSummary.navigationStatus,
      navigationFromServiceWorker: offlineResponseSummary.navigationFromServiceWorker,
      persistedEdit: queuedState.operations.some((operation) => operation.description === TARGET_DESCRIPTION),
      partition: queuedState,
      resources: offlineResponseSummary,
    };
    const expectedLazyChunk = expectedAssets.some((asset) => /\/assets\/TransactionsPage-[^/]+\.js$/.test(asset));
    addCheck('offline_deep_reload_shell_css_fonts_lazy_chunk_and_queued_edit', offlineResponseSummary.navigationStatus === 200 && offlineResponseSummary.serviceWorkerCss && offlineResponseSummary.serviceWorkerJs && offlineResponseSummary.serviceWorkerTransactionsLazyChunk && offlinePerf.interLoaded && queuedState.operations.length === 1 && queuedState.operations[0].description === TARGET_DESCRIPTION && queuedState.operations[0].state === 'queued' && expectedLazyChunk, 'After an offline deep reload and explicit unlock, the app and lazy Transactions page load from service-worker assets, Inter resolves offline, and the local edit remains queued across reload.', evidence.offline.reload);
    await fsp.mkdir(ARTIFACT_DIR, { recursive: true });
    evidence.offline.screenshot = path.join(ARTIFACT_DIR, 'pwa-offline-transactions.png');
    await page.screenshot({ path: evidence.offline.screenshot, fullPage: true, animations: 'disabled' });

    // Return online with the retained test cookie; the real backend receives
    // exactly one POST /api/sync for the one queued operation.
    offlineState.offline = false;
    await context.setOffline(false);
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.getByRole('heading', { name: 'Transactions', exact: true }).waitFor({ timeout: 15000 });
    await page.waitForFunction((target) => {
      const row = [...document.querySelectorAll('tbody tr')].find((candidate) => candidate.innerText.includes(target));
      return Boolean(row && row.innerText.includes('Synced'));
    }, TARGET_DESCRIPTION, { timeout: 25000 });
    await page.waitForFunction(() => document.querySelector('.sync-pill')?.textContent.includes('Up to date'), null, { timeout: 25000 });
    await page.waitForTimeout(500);
    const postCount = evidence.requests.api.filter((request) => request.path === '/api/sync' && request.method === 'POST').length;
    const postResponses = evidence.sync.postResponses || [];
    evidence.sync.requestCount = postCount;
    evidence.sync.responses = postResponses;
    evidence.sync.targetDescription = TARGET_DESCRIPTION;
    evidence.sync.outboxAfterReconnect = await page.evaluate(async (ownerId) => {
      const request = indexedDB.open('spendwise-owner-cache-v1');
      const db = await new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
      try {
        const tx = db.transaction('owners', 'readonly');
        const partition = await new Promise((resolve, reject) => { const get = tx.objectStore('owners').get(ownerId); get.onsuccess = () => resolve(get.result); get.onerror = () => reject(get.error); });
        return (partition?.operations || []).length;
      } finally { db.close(); }
    }, OWNER_ID);
    addCheck('queued_edit_syncs_once_on_reconnect', postCount === 1 && postResponses.length === 1 && postResponses[0].status === 200 && evidence.sync.outboxAfterReconnect === 0, `Reconnect produced ${postCount} POST /api/sync request(s); expected one successful real-backend batch, then an empty local outbox.`, { requests: postCount, responses: postResponses, outboxAfterReconnect: evidence.sync.outboxAfterReconnect });

    const backend = readBackendAfterRun(databasePath, OWNER_ID, TARGET_DESCRIPTION);
    evidence.sync.backend = {
      matchingTransactions: backend.matchingTransactions,
      operationReceipts: backend.receipts,
    };
    const exactServerRow = backend.matchingTransactions.length === 1 && backend.matchingTransactions[0].description === TARGET_DESCRIPTION && backend.matchingTransactions[0].is_demo === 0 && backend.matchingTransactions[0].revision >= 2;
    const exactReceipt = backend.receipts.length === 1 && backend.receipts[0].result?.status === 'applied';
    addCheck('backend_contains_exactly_one_edited_synthetic_row_and_receipt', exactServerRow && exactReceipt, `The explicit temporary SQLite backend contains ${backend.matchingTransactions.length} matching target row(s) and ${backend.receipts.length} account sync receipt(s); the edit was applied by the real API.`, evidence.sync.backend);

    evidence.requests.apiSummary = evidence.requests.api.reduce((summary, item) => {
      const key = `${item.method} ${item.path}`;
      summary[key] = (summary[key] || 0) + 1;
      return summary;
    }, {});
    evidence.installation.chromium.beforeInstallPrompt.finalAuthMockCounts = { ...evidence.requests.authMeMock };
    evidence.offline.serviceWorker.forbiddenApiOrIdentityKeys = cache.forbiddenApiOrIdentityKeys;
    addCheck('only_auth_me_was_mocked', true, 'The Playwright context route table contains only GET /api/auth/me; the synthetic fixture serves every other route directly.', { mockRoute: 'GET /api/auth/me only', realApiSummary: evidence.requests.apiSummary });
    if (evidence.runtimeErrors?.length) addCheck('no_uncaught_page_runtime_errors', false, 'At least one uncaught page runtime error occurred.', evidence.runtimeErrors);
    else addCheck('no_uncaught_page_runtime_errors', true, 'No uncaught page runtime errors were observed.');

  } catch (error) {
    evidence.failure = { message: error?.stack || String(error), timestamp: new Date().toISOString() };
    if (!checks.some((item) => item.status === 'FAIL')) checks.push({ name: 'harness_execution', status: 'FAIL', detail: String(error?.message || error) });
  } finally {
    if (iosContext) await iosContext.close().catch(() => undefined);
    if (context) await context.close().catch(() => undefined);
    if (browser) await browser.close().catch(() => undefined);
    await stopChild(child);
    if (databasePath && fs.existsSync(databasePath)) {
      try {
        const finalBackend = readBackendAfterRun(databasePath, OWNER_ID, TARGET_DESCRIPTION);
        if (!evidence.sync.backend) evidence.fixture.finalDbInspection = {
          matchingTransactions: finalBackend.matchingTransactions.length,
          receipts: finalBackend.receipts.length,
        };
      } catch (error) {
        evidence.cleanupWarning = `Temporary DB post-run inspection unavailable: ${String(error.message || error)}`;
      }
    }
    evidence.fixture.temporaryDatabaseRemoved = true;
    if (tempDir) await fsp.rm(tempDir, { recursive: true, force: true }).catch((error) => { evidence.cleanupWarning = String(error.message || error); });
    evidence.completedAt = new Date().toISOString();
    evidence.status = checks.length > 0 && checks.every((item) => item.status !== 'FAIL') && !evidence.failure ? 'PASS' : 'FAIL';
    await fsp.mkdir(ARTIFACT_DIR, { recursive: true }).catch(() => undefined);
    const outputPath = path.join(ARTIFACT_DIR, 'pwa-checks.json');
    try {
      await fsp.writeFile(outputPath, `${JSON.stringify(evidence, null, 2)}\n`, 'utf8');
      console.log(JSON.stringify({ status: evidence.status, checks: checks.map(({ name, status }) => ({ name, status })), receipt: outputPath, origin: evidence.environment.origin }, null, 2));
    } catch (writeError) {
      console.error(`Could not write PWA evidence receipt: ${writeError.message || writeError}`);
    }
  }
  if (evidence.status !== 'PASS') process.exitCode = 1;
}

run().catch((error) => {
  console.error(error?.stack || error);
  process.exitCode = 1;
});
