#!/usr/bin/env node
'use strict';

/*
 * Finite visual/UI verification of Spendwise's sample workspace against the
 * production web/dist and a disposable, empty SQLite fixture. Only online
 * GET /api/auth/me is fulfilled by Playwright; demo reset, sync, financial,
 * and agent requests reach the real FastAPI routes. No default DATABASE_URL,
 * production account, project settings, or application source is touched.
 *
 * Run from any directory:
 *   PLAYWRIGHT_MODULE_PATH=/tmp/spendwise-visual-tools \
 *   PWA_CHROMIUM_PATH=/usr/bin/chromium \
 *   node /home/ubuntu/spendwise/tools/verify_sample.cjs
 */

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const net = require('node:net');
const { spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');

const PROJECT = path.resolve(__dirname, '..');
const DIST = path.join(PROJECT, 'web', 'dist');
const ARTIFACT_DIR = path.resolve(process.env.SAMPLE_ARTIFACT_DIR || path.join(PROJECT, 'docs', 'screenshots', 'cia3-demo'));
const CHROMIUM = process.env.PWA_CHROMIUM_PATH || '/usr/bin/chromium';
const PYTHON = process.env.PWA_PYTHON || path.join(PROJECT, '.venv', 'bin', 'python');
const AUTH_PROJECT_ID = 'spendwise-pwa-test-project';
const OWNER_OPEN_ID = 'synthetic-mockup';
const AUTH_SECRET = 'test-only-pwa-fixture-secret-never-use-in-production';
const OWNER_ID = crypto.createHash('sha256').update(`${AUTH_PROJECT_ID}:${OWNER_OPEN_ID}`).digest('hex');
const checks = [];
const evidence = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  status: 'RUNNING',
  scope: 'Fictional synthetic workspace only; loopback browser test with a controlled 6.5-second delay before forwarding the sample reset to its real disposable backend.',
  fixture: {
    database: 'Unique temporary SQLite file; explicit DATABASE_URL; removed after run.',
    identity: 'test-only synthetic-mockup account',
    ownerId: OWNER_ID,
    authMock: 'Only online GET /api/auth/me is fulfilled; demo reset, sync, transaction, budget, and agent APIs use the real local FastAPI fixture.',
    defaultDatabaseUrlRead: false,
  },
  environment: { node: process.version, pythonExecutable: PYTHON, chromiumExecutable: CHROMIUM, origin: null, serviceWorkers: 'blocked for deterministic online UI screenshots only' },
  sample: {},
  agent: {},
  responsive: {},
  landing: {},
  api: { observed: [], authMeMockSuccesses: 0, simulatedDemoResponseDelayMs: 0 },
  screenshots: {},
  checks,
};

function check(name, passed, detail, details = undefined) {
  const row = { name, status: passed ? 'PASS' : 'FAIL', detail };
  if (details !== undefined) row.evidence = details;
  checks.push(row);
  if (!passed) throw new Error(`${name}: ${detail}`);
}
function info(name, detail, details = undefined) {
  const row = { name, status: 'INFO', detail };
  if (details !== undefined) row.evidence = details;
  checks.push(row);
}
function loadPlaywright() {
  const candidates = [process.env.PLAYWRIGHT_MODULE_PATH, '/tmp/spendwise-visual-tools'].filter(Boolean);
  for (const candidate of candidates) {
    try { return { playwright: require(require.resolve('playwright', { paths: [path.resolve(candidate)] })), resolved: candidate }; }
    catch (_) { /* try next path */ }
  }
  throw new Error('Playwright was not found; set PLAYWRIGHT_MODULE_PATH to its package directory.');
}
function createCookie() {
  const b64url = (value) => Buffer.from(value).toString('base64url');
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({ openId: OWNER_OPEN_ID, appId: AUTH_PROJECT_ID, exp: Math.floor(Date.now() / 1000) + 7200 }));
  const unsigned = `${header}.${payload}`;
  const signature = crypto.createHmac('sha256', AUTH_SECRET).update(unsigned).digest('base64url');
  return `${unsigned}.${signature}`;
}
async function reservePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}
async function startFixture(tempDir) {
  const port = await reservePort();
  const dbPath = path.join(tempDir, 'synthetic-sample.sqlite');
  const child = spawn(PYTHON, [path.join(PROJECT, 'tools', 'pwa_test_server.py'), '--db-path', dbPath, '--port', String(port), '--no-demo'], {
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
    if (child.exitCode !== null) throw new Error(`Synthetic backend exited (${child.exitCode}): ${output.slice(-5000)}`);
    try {
      const response = await fetch(`${origin}/api/health/database`, { signal: AbortSignal.timeout(1000) });
      if (response.ok && (await response.json()).status === 'ok') return { child, port, origin, dbPath, output: () => output };
    } catch (_) { /* wait for fixture startup */ }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  await stopChild(child);
  throw new Error(`Timed out starting the synthetic backend: ${output.slice(-5000)}`);
}
async function stopChild(child) {
  if (!child || child.exitCode !== null || child.killed) return;
  child.kill('SIGTERM');
  await Promise.race([once(child, 'exit').catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 5000))]);
  if (child.exitCode === null) {
    child.kill('SIGKILL');
    await Promise.race([once(child, 'exit').catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 1000))]);
  }
}
function inrRounded(paise) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(paise / 100);
}
function monthTotals(snapshot, period) {
  const rows = (snapshot.transactions || []).filter((row) => !row.is_deleted && String(row.transaction_date).startsWith(period));
  const expenses = rows.filter((row) => row.transaction_type === 'expense').reduce((sum, row) => sum + (row.amount_paise ?? Math.round(Number(row.amount) * 100)), 0);
  const income = rows.filter((row) => row.transaction_type === 'income').reduce((sum, row) => sum + (row.amount_paise ?? Math.round(Number(row.amount) * 100)), 0);
  const overall = (snapshot.budgets || []).find((row) => !row.is_deleted && row.period === period && row.category === 'Overall');
  const limit = overall ? (overall.limit_paise ?? Math.round(Number(overall.limit) * 100)) : null;
  return { rows: rows.length, expenses, income, net: income - expenses, budgetLimit: limit, budgetRemaining: limit === null ? null : limit - expenses };
}
async function main() {
  let browser = null;
  let accountContext = null;
  let publicContext = null;
  let child = null;
  let tempDir = null;
  let failure = null;
  try {
    if (!fs.existsSync(PYTHON)) throw new Error(`Python executable not found: ${PYTHON}`);
    if (!fs.existsSync(CHROMIUM)) throw new Error(`Chromium executable not found: ${CHROMIUM}`);
    for (const file of ['index.html', 'manifest.webmanifest', 'assets']) if (!fs.existsSync(path.join(DIST, file))) throw new Error(`Production build file missing: web/dist/${file}`);
    const { playwright, resolved } = loadPlaywright();
    evidence.environment.playwrightModule = resolved;
    evidence.environment.chromiumVersion = spawnSync(CHROMIUM, ['--version'], { encoding: 'utf8' }).stdout.trim();
    await fsp.mkdir(ARTIFACT_DIR, { recursive: true });
    tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'spendwise-sample-check-'));
    const fixture = await startFixture(tempDir);
    child = fixture.child;
    evidence.environment.origin = fixture.origin;
    const cookie = createCookie();
    const directHeaders = { Cookie: `webdev_app_session=${cookie}` };
    const getRealJson = async (pathname) => {
      const response = await fetch(`${fixture.origin}${pathname}`, { headers: directHeaders, signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error(`Real fixture GET ${pathname} returned HTTP ${response.status}`);
      return response.json();
    };
    const meta = await getRealJson('/api/meta');
    const initialServerSnapshot = await getRealJson('/api/sync');
    evidence.sample.period = meta.period;
    evidence.sample.initialServerTransactionCount = (initialServerSnapshot.transactions || []).filter((row) => !row.is_deleted).length;
    evidence.sample.initialServerBudgetCount = (initialServerSnapshot.budgets || []).filter((row) => !row.is_deleted).length;
    check('fixture_starts_empty', evidence.sample.initialServerTransactionCount === 0 && evidence.sample.initialServerBudgetCount === 0, 'The no-demo fixture has no visible transactions or budgets before the sample action.', { transactions: evidence.sample.initialServerTransactionCount, budgets: evidence.sample.initialServerBudgetCount, period: meta.period });

    browser = await playwright.chromium.launch({ headless: true, executablePath: CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    accountContext = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    await accountContext.addCookies([{ name: 'webdev_app_session', value: cookie, url: fixture.origin, httpOnly: true, secure: false, sameSite: 'Lax' }]);
    await accountContext.route('**/api/auth/me', async (route) => {
      if (route.request().method() !== 'GET') return route.continue();
      evidence.api.authMeMockSuccesses += 1;
      await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Cache-Control': 'no-store' }, body: JSON.stringify({ user: { id: OWNER_ID, name: 'Synthetic PWA test workspace' }, durable_storage: false }) });
    });
    await accountContext.route('**/api/demo/reset', async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      const delay = 6500;
      evidence.api.simulatedDemoResponseDelayMs = delay;
      await new Promise((resolve) => setTimeout(resolve, delay));
      await route.continue();
    });
    const page = await accountContext.newPage();
    page.on('request', (request) => {
      let url;
      try { url = new URL(request.url()); } catch (_) { return; }
      if (url.pathname.startsWith('/api/')) evidence.api.observed.push({ method: request.method(), path: url.pathname });
    });
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.goto(`${fixture.origin}/overview`, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.getByRole('heading', { name: 'Overview', exact: true }).waitFor({ timeout: 20000 });
    await page.locator('[aria-label="Sample income and expense workspace"]').waitFor({ timeout: 12000 });
    await page.waitForFunction(() => {
      const pill = document.querySelector('.sync-pill');
      return pill && /Up to date|waiting|Offline copy/i.test(pill.textContent || '');
    }, null, { timeout: 15000 });

    const initialTiles = await page.locator('.stat-tile').evaluateAll((tiles) => tiles.map((tile) => ({ label: tile.querySelector('.stat-label')?.innerText?.trim(), value: tile.querySelector('.stat-value')?.innerText?.trim() })));
    const initialMap = Object.fromEntries(initialTiles.map((tile) => [tile.label, tile.value]));
    const zeroValues = ['Expenses', 'Income', 'Net balance'].every((label) => /₹\s*0(?:\.00)?\s*$/.test(initialMap[label] || ''));
    check('overview_starts_with_zero_totals', zeroValues, 'Before loading samples, the empty synthetic workspace shows zero recorded expenses, income, and net flow.', initialTiles);
    check('sample_count_starts_zero', !(await page.locator('[aria-label="Sample income and expense workspace"]').innerText()).includes('sample transactions are included'), 'The initial workspace does not claim sample rows are present.');

    const panel = page.locator('[aria-label="Sample income and expense workspace"]');
    await page.getByRole('button', { name: 'Load sample workspace', exact: true }).click();
    const confirmationDialog = page.locator('[data-slot="alert-dialog-content"]');
    await confirmationDialog.waitFor({ timeout: 5000 });
    const confirmationText = await confirmationDialog.innerText();
    check('confirmation_dialog_opened', confirmationText.includes('Load sample income, expenses and budgets?'), 'Clicking the sample-load button opens the explicit confirmation dialog.', confirmationText);
    check('confirmation_explains_synthetic_scope', /fictional transactions/i.test(confirmationText) && /Personal transactions and budgets remain unchanged/i.test(confirmationText) && /No bank is connected/i.test(confirmationText), 'The confirmation clearly describes fictional rows, personal-data preservation, and that no bank is connected.');
    await confirmationDialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await confirmationDialog.waitFor({ state: 'hidden', timeout: 5000 });
    const afterCancel = await getRealJson('/api/sync');
    const afterCancelRows = (afterCancel.transactions || []).filter((row) => !row.is_deleted);
    check('cancel_does_not_insert_samples', afterCancelRows.length === 0, 'Cancel closes the prompt without inserting any sample transactions.', { visibleTransactions: afterCancelRows.length });

    await page.getByRole('button', { name: 'Load sample workspace', exact: true }).click();
    await confirmationDialog.getByRole('button', { name: 'Load sample workspace', exact: true }).click();
    const loadingDialogReleased = await confirmationDialog.waitFor({ state: 'hidden', timeout: 1500 }).then(() => true).catch(() => false);
    check('confirmation_closes_before_slow_sample_response', loadingDialogReleased, 'The confirmation releases its modal overlay immediately while the backend sample request is deliberately delayed for 6.5 seconds.');
    await page.getByText(/Loading sample transactions and budgets/i).waitFor({ timeout: 1500 });
    await page.getByRole('link', { name: 'Transactions', exact: true }).click();
    await page.getByRole('heading', { name: 'Transactions', exact: true }).waitFor({ timeout: 2000 });
    check('workspace_navigation_works_during_slow_load', (new URL(page.url())).pathname === '/transactions', 'The user can navigate into Transactions while the confirmed server request is still in flight.');
    await page.getByRole('link', { name: 'Overview', exact: true }).click();
    await page.getByRole('heading', { name: 'Overview', exact: true }).waitFor({ timeout: 2000 });
    const loadingButton = page.getByRole('button', { name: 'Loading samples…', exact: true });
    await loadingButton.waitFor({ timeout: 2000 });
    check('in_flight_status_survives_route_change', await page.getByText(/Loading sample transactions and budgets/i).isVisible(), 'Returning to Overview keeps the shared progress visible while the delayed request remains pending.');
    const progressPath = path.join(ARTIFACT_DIR, '06-sample-load-progress.png');
    await page.screenshot({ path: progressPath, fullPage: false, animations: 'disabled' });
    evidence.screenshots.nonBlockingSampleProgress = progressPath;
    await page.getByText(/sample transaction rows loaded\./i).waitFor({ timeout: 15000 });
    const resetRequestCount = evidence.api.observed.filter((item) => item.method === 'POST' && item.path === '/api/demo/reset').length;
    check('single_sample_reset_request_during_slow_load', resetRequestCount === 1, 'One confirmed click produces only one backend sample-reset request while the operation is pending.');
    await page.getByText(/sample transactions are included in this account’s totals/i).waitFor({ timeout: 10000 });
    const snapshot = await getRealJson('/api/sync');
    const activeSamples = (snapshot.transactions || []).filter((row) => row.is_demo && !row.is_deleted);
    const totals = monthTotals(snapshot, meta.period);
    const activeBudgets = (snapshot.budgets || []).filter((row) => !row.is_deleted && row.period === meta.period);
    evidence.sample = {
      period: meta.period,
      source: 'GET /api/sync from the real FastAPI fixture after the UI POST /api/demo/reset; all values below are derived from returned records.',
      initialServerTransactionCount: evidence.sample.initialServerTransactionCount,
      initialServerBudgetCount: evidence.sample.initialServerBudgetCount,
      activeSampleTransactionCount: activeSamples.length,
      activeSampleIncomeRows: activeSamples.filter((row) => row.transaction_type === 'income' && String(row.transaction_date).startsWith(meta.period)).length,
      activeSampleExpenseRows: activeSamples.filter((row) => row.transaction_type === 'expense' && String(row.transaction_date).startsWith(meta.period)).length,
      currentPeriod: totals,
      activeBudgetCategories: activeBudgets.map((row) => row.category).sort(),
    };
    check('confirmed_load_persisted_sample_rows', activeSamples.length > 0 && activeSamples.length === Number((await page.locator('[aria-label="Sample income and expense workspace"]').innerText()).match(/(\d+) sample transactions are included/)?.[1]), 'The explicit confirmation persists sample rows to the real temporary backend and the UI count matches the API.', { apiSampleCount: activeSamples.length, periodRows: totals.rows });
    check('income_expense_and_budget_records_present', totals.income > 0 && totals.expenses > 0 && totals.budgetRemaining !== null && activeBudgets.length > 0, 'The live fixture now has income, expenses, and a current-month budget, all read from the real sync endpoint.', { totals, budgetCategories: evidence.sample.activeBudgetCategories });

    const expected = {
      Expenses: inrRounded(totals.expenses),
      Income: inrRounded(totals.income),
      'Net balance': inrRounded(totals.net),
      'Budget remaining': totals.budgetRemaining === null ? '—' : inrRounded(totals.budgetRemaining),
    };
    const readTiles = async () => page.locator('.stat-tile').evaluateAll((tiles) => tiles.map((tile) => ({ label: tile.querySelector('.stat-label')?.innerText?.trim(), value: tile.querySelector('.stat-value')?.innerText?.trim() })));
    const actualTiles = await readTiles();
    const actualMap = Object.fromEntries(actualTiles.map((tile) => [tile.label, tile.value]));
    const tileMatches = Object.entries(expected).every(([label, value]) => actualMap[label] === value);
    check('overview_tiles_match_real_api_totals', tileMatches, 'Rendered expense, income, net-flow, and budget-left cards equal current-period totals computed from the actual API records.', { expectedFromApi: expected, rendered: actualMap, rawPaise: totals });
    check('sample_copy_distinguishes_net_flow_from_bank_balance', /not a bank balance/i.test(await panel.innerText()), 'The sample panel explicitly distinguishes recorded net flow from a bank balance.');

    await page.evaluate(async () => { await document.fonts.ready; });
    await page.waitForTimeout(2200);
    const desktopPath = path.join(ARTIFACT_DIR, '01-sample-overview-desktop.png');
    await page.screenshot({ path: desktopPath, fullPage: true, animations: 'disabled' });
    evidence.screenshots.desktopOverview = desktopPath;

    const responsiveResults = {};
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(100);
      const metrics = await page.evaluate(() => {
        const panel = document.querySelector('[aria-label="Sample income and expense workspace"]');
        const rect = panel.getBoundingClientRect();
        return {
          viewportWidth: window.innerWidth,
          documentScrollWidth: document.documentElement.scrollWidth,
          bodyScrollWidth: document.body.scrollWidth,
          panelClientWidth: panel.clientWidth,
          panelScrollWidth: panel.scrollWidth,
          panelLeft: Math.round(rect.left),
          panelRight: Math.round(rect.right),
          actionRight: Math.round(panel.querySelector('.sample-workspace-actions').getBoundingClientRect().right),
        };
      });
      responsiveResults[String(width)] = metrics;
      const noOverflow = metrics.documentScrollWidth <= width && metrics.bodyScrollWidth <= width && metrics.panelScrollWidth <= metrics.panelClientWidth + 1 && metrics.panelLeft >= 0 && metrics.panelRight <= width + 1 && metrics.actionRight <= width + 1;
      check(`responsive_${width}px_no_horizontal_overflow`, noOverflow, `At ${width}px, the sample workspace and page fit the viewport without horizontal scrolling or clipped actions.`, metrics);
      if (width === 390) {
        const phonePath = path.join(ARTIFACT_DIR, '02-sample-overview-phone.png');
        await page.screenshot({ path: phonePath, fullPage: false, animations: 'disabled' });
        evidence.screenshots.phoneOverview = phonePath;
        await page.locator('.stat-tile').last().evaluate((tile) => tile.scrollIntoView({ block: 'end', behavior: 'instant' }));
        await page.waitForTimeout(150);
        const figureRects = await page.locator('.stat-tile').evaluateAll((tiles) => tiles.map((tile) => ({
          label: tile.querySelector('.stat-label')?.textContent.trim(),
          value: tile.querySelector('.stat-value')?.textContent.trim(),
          top: tile.getBoundingClientRect().top,
          bottom: tile.getBoundingClientRect().bottom,
        })));
        check('phone_financial_figures_visible', figureRects.length === 4 && figureRects.every((rect) => rect.top >= 120 && rect.bottom <= 845), 'At 390px the scrolled screenshot visibly includes all four API-verified financial cards below the sticky header.', figureRects);
        const figuresPath = path.join(ARTIFACT_DIR, '05-phone-financial-figures.png');
        await page.screenshot({ path: figuresPath, fullPage: false, animations: 'disabled' });
        evidence.screenshots.phoneFinancialFigures = figuresPath;
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      }
    }
    evidence.responsive = responsiveResults;

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.getByRole('link', { name: 'Ask about these records', exact: true }).click();
    await page.locator('.assistant-chat-panel').waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: 'What is my net balance this month?', exact: true }).click();
    await page.locator('.assistant-answer').last().waitFor({ timeout: 15000 });
    const answer = await page.locator('.assistant-answer').last().innerText();
    const toolText = await page.locator('.assistant-tool-row').last().innerText();
    const verified = await page.locator('.assistant-verification').last().innerText();
    const trace = page.locator('.assistant-trace').last();
    await trace.locator('summary').click();
    const traceText = await trace.innerText();
    evidence.agent = { query: 'What is my net balance this month?', answer, tools: toolText, verification: verified, trace: traceText, expectedNetFromApi: totals.net, observedRealQueryRequests: evidence.api.observed.filter((item) => item.path === '/api/agent/query').length };
    const responseShowsNet = /net flow/i.test(answer) && answer.includes(inrRounded(totals.net)) && /not your bank balance/i.test(answer);
    check('agent_answers_from_saved_sample_records', responseShowsNet && /Verified against available records/i.test(verified), 'The live deterministic agent answer matches API-derived net flow and states that this is not a bank balance.', { answer, expectedNet: inrRounded(totals.net), verification: verified });
    check('agent_selected_monthly_summary_tool_and_exposed_trace', /calculate_monthly_summary/.test(toolText) && /understand/.test(traceText) && /plan/.test(traceText) && /execute/.test(traceText) && /verify/.test(traceText) && /respond/.test(traceText), 'The agent UI exposes the selected calculate_monthly_summary tool badge and its readable understand/plan/execute/verify/respond trace.', { tools: toolText, trace: traceText });
    const agentPath = path.join(ARTIFACT_DIR, '03-agent-net-flow.png');
    await page.screenshot({ path: agentPath, fullPage: true, animations: 'disabled' });
    evidence.screenshots.agentNetFlow = agentPath;
    const history = await getRealJson('/api/agent/history?limit=12');
    check('agent_question_saved_in_real_fixture_history', (history.items || []).some((item) => item.query === 'What is my net balance this month?' && (item.tools || []).includes('calculate_monthly_summary')), 'The real fixture stores the question/tool selection in its account-scoped recent-question history.');

    publicContext = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    const publicPage = await publicContext.newPage();
    await publicPage.goto(`${fixture.origin}/`, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await publicPage.getByRole('heading', { name: /Make room for/ }).waitFor({ timeout: 15000 });
    await publicPage.getByText('ILLUSTRATIVE UI PREVIEW', { exact: true }).waitFor({ timeout: 8000 });
    const previewText = await publicPage.locator('.preview-card').innerText();
    const landingPass = /FICTIONAL EXAMPLE/.test(previewText) && /EARNED · INCOME/.test(previewText) && /NET FLOW/.test(previewText) && /BUDGET LEFT/.test(previewText) && /Not a bank balance/i.test(previewText);
    evidence.landing = { previewLabel: 'ILLUSTRATIVE UI PREVIEW', fictionalLabelPresent: /FICTIONAL EXAMPLE/.test(previewText), text: previewText };
    check('public_landing_shows_labeled_fictional_example', landingPass, 'The signed-out landing preview labels its income/spend/net/budget figures as an illustrative fictional example, separate from account data.', evidence.landing);
    await publicPage.evaluate(async () => { await document.fonts.ready; });
    const landingPath = path.join(ARTIFACT_DIR, '04-landing-example.png');
    await publicPage.screenshot({ path: landingPath, fullPage: true, animations: 'disabled' });
    evidence.screenshots.landingExample = landingPath;

    const apiPaths = [...new Set(evidence.api.observed.map((item) => `${item.method} ${item.path}`))].sort();
    evidence.api.uniqueObserved = apiPaths;
    check('financial_and_agent_calls_reached_real_fixture', apiPaths.includes('POST /api/demo/reset') && apiPaths.includes('GET /api/sync') && apiPaths.includes('POST /api/agent/query'), 'Observed real UI requests include sample reset, account sync, and agent query; the harness only intercepts the online auth identity GET.', { uniqueObserved: apiPaths, authMeMockSuccesses: evidence.api.authMeMockSuccesses });
    check('no_unhandled_browser_page_errors', pageErrors.length === 0, 'The tested signed-in pages raised no uncaught browser page errors.', pageErrors);
    info('scope_limit', 'The landing figures are a fixed public illustration; workspace figures and agent answer were verified from the real synthetic SQLite fixture. This does not access a real user account or prove production deployment behavior.');
  } catch (error) {
    failure = error;
  } finally {
    if (publicContext) await publicContext.close().catch(() => undefined);
    if (accountContext) await accountContext.close().catch(() => undefined);
    if (browser) await browser.close().catch(() => undefined);
    await stopChild(child);
    if (tempDir) await fsp.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    if (failure) {
      evidence.status = 'FAIL';
      evidence.error = { message: failure.message, stack: failure.stack };
      if (!checks.some((item) => item.status === 'FAIL')) checks.push({ name: 'run_completed', status: 'FAIL', detail: failure.message });
    } else evidence.status = 'PASS';
    evidence.completedAt = new Date().toISOString();
    try {
      await fsp.mkdir(ARTIFACT_DIR, { recursive: true });
      await fsp.writeFile(path.join(ARTIFACT_DIR, 'checks.json'), `${JSON.stringify(evidence, null, 2)}\n`);
    } catch (writeError) {
      console.error(`Could not write checks.json: ${writeError.message}`);
      if (!failure) failure = writeError;
    }
  }
  if (failure) {
    console.error(`Sample workspace verification failed: ${failure.stack || failure}`);
    process.exitCode = 1;
  } else {
    console.log(`Sample workspace verification ${evidence.status}: ${checks.filter((item) => item.status === 'PASS').length} checks passed.`);
    console.log(`Evidence: ${path.join(ARTIFACT_DIR, 'checks.json')}`);
  }
}

main().catch((error) => { console.error(error.stack || error); process.exitCode = 1; });
