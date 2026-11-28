(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const pageContent = $('#page-content');
  const periodInput = $('#period-picker');
  const dialog = $('#app-dialog');
  const dialogContent = $('#dialog-content');
  const toastRegion = $('#toast-region');
  const fmtMoney = (amount, digits = 2) => {
    const n = Number(amount);
    if (!Number.isFinite(n)) return '—';
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
  };
  const fmtPeriod = (period) => {
    if (!/^\d{4}-\d{2}$/.test(String(period || ''))) return String(period || '');
    const [year, month] = period.split('-').map(Number);
    return new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1));
  };
  const fmtDate = (date) => {
    if (!date) return '—';
    const parsed = new Date(`${date}T00:00:00`);
    return Number.isNaN(parsed.getTime()) ? String(date) : new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(parsed);
  };
  const periodShort = (period) => {
    if (!/^\d{4}-\d{2}$/.test(String(period || ''))) return String(period || '');
    const [year, month] = period.split('-').map(Number);
    return new Intl.DateTimeFormat('en', { month: 'short' }).format(new Date(year, month - 1, 1));
  };
  const safeNumber = (n, fallback = 0) => Number.isFinite(Number(n)) ? Number(n) : fallback;
  const clamp = (n, low, high) => Math.min(high, Math.max(low, safeNumber(n, low)));
  const state = {
    page: normalizePage(document.body.dataset.page), period: '', meta: null,
    transactionPage: 1, pageSize: 20, transactionSearch: '', transactionCategory: '', transactionType: '',
    conversation: [], importFeedback: null
  };
  let pageRequestGeneration = 0;
  let assistantRequestId = 0;
  const titles = {
    dashboard: ['Monthly financial overview.', 'Monitor spending progress against your monthly plan.', 'FINANCIAL WORKSPACE'],
    transactions: ['Transaction register.', 'Review, categorize, and reconcile every recorded transaction.', 'ACTIVITY LOG'],
    budgets: ['Budget control.', 'Track planned limits against actual spending.', 'MONTHLY CONTROL'],
    assistant: ['Analysis desk.', 'Ask about actuals, budget variances, and spending patterns.', 'SPENDWISE INTELLIGENCE'],
    insights: ['Performance and exceptions.', 'Inspect unusual activity and the projected month ahead.', 'INSIGHTS REPORT']
  };
  const navLabels = { dashboard: 'Overview', transactions: 'Transactions', budgets: 'Budgets', assistant: 'Assistant', insights: 'Insights' };
  const donutColors = ['#4387c0', '#ed9b3b', '#4e9b80', '#da735a', '#7e78b4', '#27a0a8', '#c56b98', '#8e9845', '#607994', '#a77c50'];

  function normalizePage(value) {
    const clean = String(value || 'dashboard').replace(/^\/+|\/+$/g, '');
    return ['transactions', 'budgets', 'assistant', 'insights'].includes(clean) ? clean : 'dashboard';
  }
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }
  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
    return node;
  }
  function link(href, label, className = 'panel-link') {
    const node = el('a', className, label);
    node.href = href;
    return node;
  }
  function button(label, className, handler, ariaLabel) {
    const node = el('button', `button ${className || 'button-quiet'}`, label);
    node.type = 'button';
    if (ariaLabel) node.setAttribute('aria-label', ariaLabel);
    node.addEventListener('click', handler);
    return node;
  }
  function readableError(error) {
    return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
  }
  function detailMessage(detail) {
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail)) {
      return detail.map((item) => {
        if (item && typeof item === 'object') {
          const loc = Array.isArray(item.loc) ? item.loc.filter((part) => part !== 'body').join(' › ') : '';
          const msg = typeof item.msg === 'string' ? item.msg : JSON.stringify(item);
          return loc ? `${loc}: ${msg}` : msg;
        }
        return String(item);
      }).join(' · ');
    }
    if (detail && typeof detail === 'object') return typeof detail.message === 'string' ? detail.message : JSON.stringify(detail);
    return '';
  }
  async function api(url, options = {}) {
    const request = { ...options, headers: { ...(options.headers || {}) } };
    if (request.body && !(request.body instanceof FormData) && typeof request.body !== 'string') {
      request.headers['Content-Type'] = 'application/json';
      request.body = JSON.stringify(request.body);
    }
    let response;
    try {
      response = await fetch(url, request);
    } catch (_error) {
      throw new Error('Could not reach Spendwise. Check that the local app is running and try again.');
    }
    const type = response.headers.get('content-type') || '';
    let payload = null;
    if (type.includes('application/json')) {
      try { payload = await response.json(); } catch (_error) { payload = null; }
    } else {
      try { payload = await response.text(); } catch (_error) { payload = ''; }
    }
    if (!response.ok) {
      const detail = payload && typeof payload === 'object' ? detailMessage(payload.detail) : '';
      const fallback = typeof payload === 'string' && payload.trim() ? payload.trim().slice(0, 240) : '';
      throw new Error(detail || fallback || `Request failed (${response.status}). Please try again.`);
    }
    if (type.includes('application/json') && payload === null) throw new Error('The server returned an unreadable response.');
    return payload;
  }
  function toast(message, kind = 'success', action = null) {
    const node = el('div', `toast ${kind}`, message);
    let timeout = 4200;
    if (action) {
      const retry = button(action.label, 'button-secondary button-small', action.handler);
      retry.style.pointerEvents = 'auto';
      retry.style.marginLeft = '10px';
      node.append(retry);
      timeout = 10000;
    }
    toastRegion.append(node);
    window.setTimeout(() => node.remove(), timeout);
  }
  function setBusy(message = 'Getting your numbers in order…') {
    pageContent.setAttribute('aria-busy', 'true');
    const loading = el('div', 'loading-state');
    loading.append(el('span', 'loading-pulse'), document.createTextNode(message));
    pageContent.replaceChildren(loading);
  }
  function setReady(...nodes) {
    pageContent.setAttribute('aria-busy', 'false');
    pageContent.replaceChildren(...nodes.filter(Boolean));
  }
  function showPageError(error, retry) {
    const wrap = el('div', 'error-state');
    wrap.append(el('span', 'empty-icon', '!'), el('strong', '', 'We couldn’t load this view.'), el('p', '', readableError(error)), button('Try again', 'button-secondary button-small', retry));
    setReady(wrap);
  }
  function emptyState(title, description, icon = '↗') {
    const wrap = el('div', 'empty-state');
    wrap.append(el('span', 'empty-icon', icon), el('strong', '', title), el('p', '', description));
    return wrap;
  }
  function getPeriodQuery() { return `period=${encodeURIComponent(state.period)}`; }
  function setPageHeading() {
    const [title, subtitle, eyebrow] = titles[state.page] || titles.dashboard;
    $('#page-title').textContent = title;
    $('#page-subtitle').textContent = subtitle;
    $('#page-eyebrow').textContent = eyebrow;
    $('#crumb-current').textContent = navLabels[state.page] || 'Overview';
    $('#heading-meta').textContent = state.period ? fmtPeriod(state.period) : '';
    document.title = `${navLabels[state.page] || 'Overview'} · Spendwise`;
    document.querySelectorAll('[data-nav]').forEach((node) => {
      if (node.dataset.nav === state.page) node.setAttribute('aria-current', 'page');
      else node.removeAttribute('aria-current');
    });
  }
  function renderDemoNotice() {
    const host = $('#demo-notice');
    host.replaceChildren();
    const count = safeNumber(state.meta && state.meta.demo_count);
    if (count <= 0) return;
    const notice = el('div', 'demo-notice');
    const copy = el('div', 'demo-copy');
    copy.append(el('span', 'demo-symbol', '✳'));
    const message = el('span');
    const strong = el('strong', '', `${count} synthetic ${count === 1 ? 'record' : 'records'}`);
    message.append(strong, document.createTextNode(' are included in your local demo data. Synthetic items are labelled throughout.'));
    copy.append(message);
    const actions = el('div', 'demo-actions');
    const reset = el('button', '', 'Reset demo data');
    reset.type = 'button';
    reset.addEventListener('click', resetDemo);
    const clear = el('button', '', 'Clear synthetic data');
    clear.type = 'button';
    clear.addEventListener('click', clearDemo);
    actions.append(reset, clear);
    notice.append(copy, actions);
    host.append(notice);
  }
  async function refreshMeta() {
    state.meta = await api('/api/meta');
    if (!state.period) state.period = state.meta.period;
    periodInput.value = state.period;
    renderDemoNotice();
    setPageHeading();
  }
  async function resetDemo() {
    if (!window.confirm('Reset synthetic demo records and demo budgets? Your own transactions and budgets will be preserved.')) return;
    try {
      const result = await api('/api/demo/reset', { method: 'POST', body: { confirm: true } });
      await refreshAfterMutation(`Demo data reset. ${safeNumber(result.demo_count)} synthetic records are available.`);
    } catch (error) { toast(readableError(error), 'error'); }
  }
  async function clearDemo() {
    if (!window.confirm('Remove synthetic demo transactions and budgets? Your own transactions and budgets will be preserved. This cannot be undone.')) return;
    try {
      const result = await api('/api/demo', { method: 'DELETE', body: { confirm: true } });
      await refreshAfterMutation(`${safeNumber(result.deleted)} synthetic records cleared. Your own data was kept.`);
    } catch (error) { toast(readableError(error), 'error'); }
  }
  async function loadCurrentPage() {
    const requestId = ++pageRequestGeneration;
    const requestedPage = state.page;
    setPageHeading();
    if (requestedPage === 'assistant') { renderAssistant(); return true; }
    setBusy();
    try {
      if (requestedPage === 'transactions') return await loadTransactions(false, requestId);
      if (requestedPage === 'budgets') return await loadBudgets(requestId);
      if (requestedPage === 'insights') return await loadInsights(requestId);
      return await loadDashboard(requestId);
    } catch (error) {
      if (requestId !== pageRequestGeneration || requestedPage !== state.page) return false;
      showPageError(error, loadCurrentPage);
      return false;
    }
  }
  async function refreshAfterMutation(successText) {
    toast(successText, 'success');
    try {
      await refreshCurrentView();
    } catch (error) {
      notifyRefreshFailure(error);
    }
  }
  async function refreshCurrentView() {
    await refreshMeta();
    const refreshed = await loadCurrentPage();
    if (!refreshed) throw new Error('The saved data could not be reloaded.');
  }
  function notifyRefreshFailure(error) {
    toast(`Your change was saved, but the view could not be refreshed: ${readableError(error)}`, 'error', {
      label: 'Retry refresh',
      handler: async () => {
        try {
          await refreshCurrentView();
          toast('View refreshed.', 'success');
        } catch (retryError) {
          notifyRefreshFailure(retryError);
        }
      }
    });
  }

  function panel(title, subtitle, right) {
    const section = el('section', 'panel');
    const header = el('div', 'panel-header');
    const group = el('div');
    group.append(el('h2', 'panel-title', title));
    if (subtitle) group.append(el('div', 'panel-subtitle', subtitle));
    header.append(group);
    if (right) header.append(right);
    section.append(header);
    return { section, body: section };
  }
  function formatTrendLabel(period) { return periodShort(period); }
  function createTrendChart(trend, height = 220) {
    const wrap = el('div', 'chart-wrap');
    if (!Array.isArray(trend) || !trend.length) {
      wrap.append(emptyState('No trend data yet', 'Monthly spending will appear here once this period has recorded transactions.', '⌁'));
      return wrap;
    }
    const width = 620, h = height, left = 39, right = 9, top = 15, bottom = 31;
    const chartW = width - left - right, chartH = h - top - bottom;
    const expenses = trend.map((row) => Math.max(0, safeNumber(row.expenses)));
    const incomes = trend.map((row) => Math.max(0, safeNumber(row.income)));
    const peak = Math.max(...expenses, ...incomes, 1);
    const upper = peak * 1.12;
    const x = (index) => left + (trend.length === 1 ? chartW / 2 : (chartW * index) / (trend.length - 1));
    const y = (value) => top + chartH - (value / upper) * chartH;
    const svg = svgEl('svg', { viewBox: `0 0 ${width} ${h}`, role: 'img', 'aria-label': 'Monthly expenses and income trend' });
    const defs = svgEl('defs');
    const gradient = svgEl('linearGradient', { id: 'chartFill', x1: '0', x2: '0', y1: '0', y2: '1' });
    gradient.append(svgEl('stop', { offset: '0%', 'stop-color': '#4787c3', 'stop-opacity': '.32' }), svgEl('stop', { offset: '100%', 'stop-color': '#4787c3', 'stop-opacity': '0' }));
    defs.append(gradient); svg.append(defs);
    for (let i = 0; i <= 3; i += 1) {
      const value = upper * (1 - i / 3), gy = top + chartH * i / 3;
      svg.append(svgEl('line', { x1: left, y1: gy, x2: width - right, y2: gy, class: 'chart-gridline' }));
      const label = svgEl('text', { x: left - 7, y: gy + 3, 'text-anchor': 'end', class: 'chart-axis-label' });
      label.textContent = value >= 1000 ? `${Math.round(value / 1000)}k` : Math.round(value).toString(); svg.append(label);
    }
    trend.forEach((row, index) => {
      const label = svgEl('text', { x: x(index), y: h - 9, 'text-anchor': 'middle', class: 'chart-axis-label' });
      label.textContent = formatTrendLabel(row.period); svg.append(label);
    });
    const pathFor = (values) => values.map((value, index) => `${index ? 'L' : 'M'} ${x(index).toFixed(2)} ${y(value).toFixed(2)}`).join(' ');
    const linePath = pathFor(expenses);
    const area = svgEl('path', { d: `${linePath} L ${x(trend.length - 1)} ${top + chartH} L ${x(0)} ${top + chartH} Z`, class: 'chart-area' });
    const expensePath = svgEl('path', { d: linePath, class: 'chart-line' });
    const incomePath = svgEl('path', { d: pathFor(incomes), class: 'chart-line-income' });
    svg.append(area, incomePath, expensePath);
    expenses.forEach((value, index) => svg.append(svgEl('circle', { cx: x(index), cy: y(value), r: 3.5, class: 'chart-point' })));
    wrap.append(svg);
    return wrap;
  }
  function createDonut(categories, expenseTotal) {
    const layout = el('div', 'donut-layout');
    if (!Array.isArray(categories) || !categories.length || categories.every((item) => safeNumber(item.amount) <= 0)) {
      layout.append(emptyState('No categories to show', 'Category totals will appear as spending is recorded.', '◌'));
      return layout;
    }
    const svg = svgEl('svg', { class: 'donut-chart', viewBox: '0 0 160 160', role: 'img', 'aria-label': 'Expense breakdown by category' });
    const radius = 59, circumference = 2 * Math.PI * radius;
    svg.append(svgEl('circle', { cx: 80, cy: 80, r: radius, class: 'donut-track' }));
    let offset = 0;
    categories.forEach((item, index) => {
      const pct = Math.max(0, safeNumber(item.percent));
      const length = circumference * Math.min(pct, 100) / 100;
      if (length > 0) {
        svg.append(svgEl('circle', { cx: 80, cy: 80, r: radius, class: 'donut-segment', stroke: donutColors[index % donutColors.length], 'stroke-dasharray': `${length} ${circumference - length}`, 'stroke-dashoffset': -offset }));
        offset += length;
      }
    });
    const center = elSvgText('text', 'donut-center', '80', '77', fmtMoney(expenseTotal, 0));
    center.setAttribute('class', 'donut-center donut-total');
    const centerLabel = elSvgText('text', 'donut-center', '80', '92', 'total expenses');
    centerLabel.setAttribute('class', 'donut-center donut-caption');
    svg.append(center, centerLabel);
    const legend = el('div', 'category-legend');
    categories.slice(0, 7).forEach((item, index) => {
      const row = el('div', 'category-legend-row');
      const swatch = el('span', 'swatch'); swatch.style.backgroundColor = donutColors[index % donutColors.length];
      row.append(swatch, el('span', 'cat-name', item.category), el('span', 'cat-value', `${Math.round(safeNumber(item.percent))}%`));
      legend.append(row);
    });
    layout.append(svg, legend);
    return layout;
  }
  function elSvgText(tag, className, x, y, value) {
    const node = svgEl(tag, { x, y, class: className });
    node.textContent = String(value);
    return node;
  }
  function progressBar(percent, status) {
    const track = el('div', 'progress-track');
    const fill = el('div', `progress-fill ${status === 'exceeded' ? 'exceeded' : status === 'warning' ? 'warning' : ''}`);
    fill.style.width = `${clamp(percent, 0, 100)}%`;
    fill.setAttribute('role', 'progressbar');
    fill.setAttribute('aria-valuemin', '0'); fill.setAttribute('aria-valuemax', '100'); fill.setAttribute('aria-valuenow', `${Math.round(clamp(percent, 0, 100))}`);
    track.append(fill);
    return track;
  }
  function budgetProgressRows(budgets) {
    const list = el('div', 'budget-list');
    if (!Array.isArray(budgets) || !budgets.length) {
      list.append(el('p', 'empty-inline', 'No budgets for this month yet. Add one to keep a gentle eye on spending.'));
      return list;
    }
    budgets.slice(0, 5).forEach((budget) => {
      const row = el('div', 'budget-row');
      const top = el('div', 'budget-row-top');
      top.append(el('span', 'budget-label', budget.category), el('span', 'budget-amount', `${fmtMoney(budget.spent, 0)} / ${fmtMoney(budget.limit, 0)}`));
      const foot = el('div', 'budget-foot');
      foot.append(el('span', '', budget.status === 'exceeded' ? `${fmtMoney(Math.abs(safeNumber(budget.remaining)), 0)} over limit` : `${fmtMoney(budget.remaining, 0)} remaining`), el('span', budget.status === 'exceeded' ? 'budget-alert' : '', `${Math.round(safeNumber(budget.percent))}%`));
      row.append(top, progressBar(budget.percent, budget.status), foot);
      list.append(row);
    });
    return list;
  }
  function transactionRow(transaction, actions = false) {
    const tr = el('tr');
    const name = el('td');
    const identity = el('div', 'transaction-name');
    identity.append(el('span', 'transaction-glyph', transaction.transaction_type === 'income' ? '↙' : '↗'));
    const text = el('span');
    const strong = el('strong', '', transaction.description || 'Untitled transaction');
    if (transaction.is_demo) strong.append(el('span', 'demo-badge', 'SYNTHETIC'));
    text.append(strong, el('small', '', transaction.merchant || fmtDate(transaction.transaction_date)));
    identity.append(text); name.append(identity);
    const category = el('td'); category.append(el('span', 'category-pill', transaction.category || 'Uncategorised'));
    const date = el('td', '', fmtDate(transaction.transaction_date));
    const amount = el('td', `amount-cell ${transaction.transaction_type === 'income' ? 'income' : ''}`, `${transaction.transaction_type === 'income' ? '+' : '−'}${fmtMoney(transaction.amount)}`);
    tr.append(name, category, date, amount);
    if (actions) {
      const actionCell = el('td');
      const tools = el('div', 'row-actions');
      tools.append(textAction('Edit', () => openTransactionDialog(transaction), 'edit transaction'), textAction('Delete', () => deleteTransaction(transaction), 'delete transaction', true));
      actionCell.append(tools); tr.append(actionCell);
    }
    return tr;
  }
  function textAction(label, handler, ariaLabel, danger = false) {
    const node = el('button', `text-action${danger ? ' delete' : ''}`, label);
    node.type = 'button'; node.setAttribute('aria-label', ariaLabel); node.addEventListener('click', handler);
    return node;
  }
  function createTransactionTable(items, actions = false) {
    const wrap = el('div', 'transaction-table-wrap');
    if (!Array.isArray(items) || !items.length) {
      wrap.append(el('div', 'empty-inline', 'No transactions found for this view.'));
      return wrap;
    }
    const table = el('table', 'data-table');
    const thead = el('thead'); const heading = el('tr');
    ['TRANSACTION', 'CATEGORY', 'DATE', 'AMOUNT'].forEach((label) => heading.append(el('th', '', label)));
    if (actions) heading.append(el('th', '', 'ACTIONS'));
    thead.append(heading);
    const tbody = el('tbody'); items.forEach((item) => tbody.append(transactionRow(item, actions)));
    table.append(thead, tbody); wrap.append(table);
    return wrap;
  }
  async function loadDashboard(requestId) {
    const data = await api(`/api/dashboard?${getPeriodQuery()}`);
    if (requestId !== pageRequestGeneration || state.page !== 'dashboard') return false;
    const root = el('div', 'page-section');
    const kpis = el('div', 'kpi-grid');
    const kpiDefinitions = [
      ['Monthly expenses', data.expenses, 'expense', data.change_percent === null || data.change_percent === undefined ? 'Compared with last month · no baseline' : `${Math.abs(safeNumber(data.change_percent)).toFixed(1)}% ${safeNumber(data.change_percent) > 0 ? 'above' : safeNumber(data.change_percent) < 0 ? 'below' : 'unchanged'} last month`],
      ['Income received', data.income, 'income', 'Recorded income this month'],
      ['Net balance', data.balance, 'balance', 'Income less expenses'],
      ['Budget remaining', data.remaining_budget, 'budget', data.overall_budget === null || data.overall_budget === undefined ? 'No overall budget set' : `of ${fmtMoney(data.overall_budget, 0)} overall budget`]
    ];
    kpiDefinitions.forEach(([label, amount, tone, foot]) => {
      const card = el('article', 'kpi-card');
      const labelRow = el('div', 'kpi-label'); labelRow.append(el('span', `kpi-mark ${tone}`), document.createTextNode(label));
      card.append(labelRow, el('div', 'kpi-value', amount === null || amount === undefined ? '—' : fmtMoney(amount, 0)), el('div', `kpi-foot ${tone === 'expense' && data.change_percent !== null && data.change_percent !== undefined ? (safeNumber(data.change_percent) > 0 ? 'negative' : 'positive') : ''}`, foot));
      kpis.append(card);
    });
    root.append(kpis);
    const topGrid = el('div', 'dashboard-grid');
    const trendPanel = panel('Monthly spending trend', 'Recorded expenses and income by month', el('div', 'chart-legend'));
    trendPanel.section.querySelector('.chart-legend').append(el('span', '', '● Expenses'), el('span', '', '● Income'));
    trendPanel.section.querySelector('.chart-legend span').style.color = '#82b867';
    trendPanel.section.querySelectorAll('.chart-legend span')[1].style.color = '#aabdb1';
    trendPanel.section.append(createTrendChart(data.trend));
    const categoryPanel = panel('Where it went', 'This month’s recorded expense mix');
    categoryPanel.section.append(createDonut(data.categories, data.expenses));
    topGrid.append(trendPanel.section, categoryPanel.section);
    root.append(topGrid);
    const lowerGrid = el('div', 'dashboard-grid');
    const budgetPanel = panel('Budget pulse', 'Limits compared with actual spending', link('/budgets', 'Manage budgets →'));
    budgetPanel.section.append(budgetProgressRows(data.budgets));
    const recentPanel = panel('Recent transactions', 'Your latest recorded activity', link('/transactions', 'View all →'));
    const recent = Array.isArray(data.recent_transactions) ? data.recent_transactions : [];
    recentPanel.section.append(createTransactionTable(recent.slice(0, 5)));
    lowerGrid.append(budgetPanel.section, recentPanel.section);
    root.append(lowerGrid);
    const leadBudget = (Array.isArray(data.budgets) ? data.budgets : []).find((item) => item.status === 'exceeded' || item.status === 'warning');
    const leadingCategory = (Array.isArray(data.categories) ? [...data.categories] : []).sort((a, b) => safeNumber(b.amount) - safeNumber(a.amount))[0];
    let observation;
    if (leadBudget) observation = `${leadBudget.category} spending is ${leadBudget.status === 'exceeded' ? 'over' : 'approaching'} its budget limit. Review the progress before planning more in this category.`;
    else if (data.change_percent !== null && data.change_percent !== undefined) {
      const movement = safeNumber(data.change_percent);
      observation = movement === 0 ? 'Recorded expenses are level with the previous month.' : `Recorded expenses are ${Math.abs(movement).toFixed(1)}% ${movement > 0 ? 'higher' : 'lower'} than the previous month.`;
    } else if (leadingCategory && safeNumber(leadingCategory.amount) > 0) observation = `${leadingCategory.category} is your largest recorded expense category this month at ${fmtMoney(leadingCategory.amount, 0)}.`;
    else observation = 'There is not enough monthly history for a comparison yet. Your recorded activity will appear here as it builds.';
    const insightPanel = panel('A note from your numbers', 'A measured read of this month', link('/assistant', 'Explore with the agent →'));
    insightPanel.section.append(el('p', 'example-intro', observation));
    root.append(insightPanel.section);
    if (requestId !== pageRequestGeneration || state.page !== 'dashboard') return false;
    setReady(root);
    return true;
  }

  function makeSelect(label, options, selected = '', className = 'field-control') {
    const select = el('select', className);
    select.setAttribute('aria-label', label);
    options.forEach((entry) => {
      const option = el('option', '', entry.label);
      option.value = entry.value;
      if (entry.value === selected) option.selected = true;
      select.append(option);
    });
    return select;
  }
  async function loadTransactions(preserveSearchFocus = false, requestId = ++pageRequestGeneration) {
    const params = new URLSearchParams({ period: state.period, page: String(state.transactionPage), page_size: String(state.pageSize) });
    if (state.transactionSearch.trim()) params.set('search', state.transactionSearch.trim());
    if (state.transactionCategory) params.set('category', state.transactionCategory);
    if (state.transactionType) params.set('transaction_type', state.transactionType);
    const response = await api(`/api/transactions?${params.toString()}`);
    if (requestId !== pageRequestGeneration || state.page !== 'transactions') return false;
    renderTransactions(response, preserveSearchFocus);
    return true;
  }
  function queueTransactionReload(preserveSearchFocus = false, delay = 0) {
    const requestId = ++pageRequestGeneration;
    const load = () => loadTransactions(preserveSearchFocus, requestId).catch((error) => {
      if (requestId === pageRequestGeneration && state.page === 'transactions') showPageError(error, loadCurrentPage);
    });
    if (delay) return window.setTimeout(load, delay);
    load();
    return null;
  }
  function renderTransactions(response, preserveSearchFocus = false) {
    const root = el('div', 'page-section');
    const toolbar = el('div', 'toolbar');
    const search = el('input', 'field-control search-control'); search.type = 'search'; search.placeholder = 'Search descriptions or merchants'; search.setAttribute('aria-label', 'Search transactions'); search.value = state.transactionSearch;
    let searchTimer;
    search.addEventListener('input', () => { state.transactionSearch = search.value; state.transactionPage = 1; clearTimeout(searchTimer); searchTimer = queueTransactionReload(true, 300); });
    const categories = [{ label: 'All categories', value: '' }, ...(state.meta.categories || []).map((category) => ({ label: category, value: category }))];
    const category = makeSelect('Filter by category', categories, state.transactionCategory);
    category.addEventListener('change', () => { state.transactionCategory = category.value; state.transactionPage = 1; queueTransactionReload(); });
    const types = [{ label: 'All types', value: '' }, { label: 'Expenses', value: 'expense' }, { label: 'Income', value: 'income' }];
    const type = makeSelect('Filter by type', types, state.transactionType);
    type.addEventListener('change', () => { state.transactionType = type.value; state.transactionPage = 1; queueTransactionReload(); });
    const spacer = el('span', 'toolbar-spacer');
    const importLabel = el('label', 'button button-quiet button-small csv-label', 'Import CSV');
    const fileInput = el('input'); fileInput.type = 'file'; fileInput.accept = '.csv,text/csv'; fileInput.setAttribute('aria-label', 'Choose CSV file to import');
    fileInput.addEventListener('change', () => { if (fileInput.files && fileInput.files[0]) importCSV(fileInput.files[0]); fileInput.value = ''; });
    importLabel.append(fileInput);
    const sample = link('/static/sample.csv', 'Illustrative sample CSV ↓', 'button button-secondary button-small');
    sample.setAttribute('download', 'sample.csv');
    sample.title = 'Illustrative rows; importing them creates ordinary user records, not synthetic demo records.';
    sample.setAttribute('aria-label', 'Download illustrative sample CSV; importing its rows creates ordinary user records, not synthetic demo records');
    toolbar.append(search, category, type, spacer, importLabel, sample);
    root.append(toolbar);
    if (state.importFeedback) root.append(renderImportFeedback(state.importFeedback));
    const card = el('section', 'transaction-page-table');
    const total = safeNumber(response.total);
    const first = total === 0 ? 0 : (safeNumber(response.page, state.transactionPage) - 1) * safeNumber(response.page_size, state.pageSize) + 1;
    const last = Math.min(total, safeNumber(response.page, state.transactionPage) * safeNumber(response.page_size, state.pageSize));
    card.append(el('div', 'page-statline', total ? `Showing ${first}–${last} of ${total} ${total === 1 ? 'record' : 'records'} · ${fmtPeriod(state.period)}` : `No records for ${fmtPeriod(state.period)}`));
    card.append(createTransactionTable(response.items, true));
    const footer = el('div', 'table-footer');
    footer.append(el('span', '', `${total} ${total === 1 ? 'transaction' : 'transactions'}`));
    const pageControls = el('div', 'table-footer-controls');
    const pageCount = Math.max(1, Math.ceil(total / safeNumber(response.page_size, state.pageSize)));
    const prev = el('button', 'pager-button', '← Previous'); prev.type = 'button'; prev.disabled = safeNumber(response.page, 1) <= 1;
    prev.addEventListener('click', () => { state.transactionPage = Math.max(1, safeNumber(response.page, 1) - 1); loadCurrentPage(); });
    const next = el('button', 'pager-button', 'Next →'); next.type = 'button'; next.disabled = safeNumber(response.page, 1) >= pageCount;
    next.addEventListener('click', () => { state.transactionPage = Math.min(pageCount, safeNumber(response.page, 1) + 1); loadCurrentPage(); });
    pageControls.append(prev, el('span', '', `Page ${safeNumber(response.page, 1)} of ${pageCount}`), next);
    footer.append(pageControls); card.append(footer); root.append(card);
    setReady(root);
    if (preserveSearchFocus) {
      const refreshedSearch = $('.search-control');
      if (refreshedSearch) { refreshedSearch.focus(); const cursor = refreshedSearch.value.length; refreshedSearch.setSelectionRange(cursor, cursor); }
    }
  }
  async function importCSV(file) {
    if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') { toast('Choose a CSV file to import.', 'error'); return; }
    if (file.size > 1024 * 1024) { toast('This CSV is larger than the 1 MiB import limit.', 'error'); return; }
    try {
      // The backend is the authoritative parser: it validates headers, quoting,
      // row count, and each transaction, then returns row-specific errors.
      const form = new FormData(); form.append('file', file);
      toast('Validating and importing CSV…', 'success');
      const result = await api('/api/transactions/import', { method: 'POST', body: form });
      state.importFeedback = { ...result, fileName: file.name };
      await refreshAfterMutation(`${safeNumber(result.imported)} ${safeNumber(result.imported) === 1 ? 'transaction imported' : 'transactions imported'}.`);
    } catch (error) { toast(readableError(error), 'error'); }
  }
  function renderImportFeedback(result) {
    const box = el('div', 'import-feedback');
    const imported = safeNumber(result.imported);
    const total = safeNumber(result.total_rows);
    const errors = Array.isArray(result.errors) ? result.errors : [];
    box.append(el('strong', '', `CSV import · ${result.fileName || 'selected file'}`));
    box.append(el('div', 'success-line', `${imported} of ${total} ${total === 1 ? 'row was' : 'rows were'} imported successfully.`));
    if (errors.length) {
      box.append(el('div', '', `${errors.length} ${errors.length === 1 ? 'row needs' : 'rows need'} attention:`));
      const list = el('ul');
      errors.forEach((item) => list.append(el('li', '', `Row ${item.row ?? '?'}: ${item.error || 'Invalid row'}`)));
      box.append(list);
    } else if (total > 0) box.append(el('div', 'success-line', 'All rows were accepted.'));
    return box;
  }

  function openDialog(title, description, formNode) {
    dialogContent.replaceChildren();
    const heading = el('h2', 'dialog-heading', title); heading.id = 'dialog-title';
    dialogContent.append(heading);
    if (description) dialogContent.append(el('p', 'dialog-description', description));
    dialogContent.append(formNode);
    if (!dialog.open) dialog.showModal();
  }
  function addFormField(form, labelText, input, options = {}) {
    const wrap = el('label', `form-field-wrap${options.full ? ' full' : ''}`);
    wrap.append(el('span', 'form-label', labelText), input);
    if (options.help) wrap.append(el('span', 'field-help', options.help));
    form.append(wrap);
    return wrap;
  }
  function openTransactionDialog(transaction = null) {
    const editing = Boolean(transaction && transaction.id !== undefined);
    const form = el('form', 'form-grid');
    const description = el('input', 'form-field'); description.type = 'text'; description.required = true; description.maxLength = 140; description.autocomplete = 'off'; description.placeholder = 'e.g. Weekly groceries'; description.value = transaction?.description || '';
    const amount = el('input', 'form-field'); amount.type = 'number'; amount.inputMode = 'decimal'; amount.step = '0.01'; amount.min = '0.01'; amount.required = true; amount.placeholder = '0.00'; amount.value = transaction ? String(Number(transaction.amount)) : '';
    const date = el('input', 'form-field'); date.type = 'date'; date.required = true; date.value = transaction?.transaction_date || (state.meta && state.meta.today) || '';
    const type = makeSelect('Transaction type', [{ label: 'Expense', value: 'expense' }, { label: 'Income', value: 'income' }], transaction?.transaction_type || 'expense', 'form-field');
    const catOptions = [{ label: 'Suggest from description', value: '' }, ...(state.meta?.categories || []).map((value) => ({ label: value, value }))];
    const category = makeSelect('Category', catOptions, transaction?.category || '', 'form-field');
    let suggestionSelected = false;
    let categoryManuallyChanged = editing;
    const suggestionStatus = el('div', 'suggestion-status');
    const merchant = el('input', 'form-field'); merchant.type = 'text'; merchant.maxLength = 100; merchant.placeholder = 'Optional'; merchant.value = transaction?.merchant || '';
    const notes = el('textarea', 'form-field textarea'); notes.maxLength = 500; notes.placeholder = 'Optional context'; notes.value = transaction?.notes || '';
    const error = el('div', 'form-error'); error.setAttribute('role', 'alert');
    const actions = el('div', 'dialog-actions');
    const cancel = button('Cancel', 'button-quiet', () => dialog.close());
    const save = el('button', 'button button-primary', editing ? 'Save changes' : 'Add transaction'); save.type = 'submit';
    actions.append(cancel, save);
    addFormField(form, 'Description', description, { full: true });
    addFormField(form, 'Amount (₹)', amount);
    addFormField(form, 'Date', date);
    addFormField(form, 'Type', type);
    const categoryWrap = addFormField(form, 'Category', category);
    categoryWrap.append(suggestionStatus);
    addFormField(form, 'Merchant', merchant);
    addFormField(form, 'Notes', notes, { full: true });
    form.append(error, actions);
    category.addEventListener('change', () => { categoryManuallyChanged = true; suggestionSelected = false; suggestionStatus.textContent = category.value ? 'Category selected by you.' : 'Spendwise can suggest a category from the description.'; });
    description.addEventListener('blur', async () => {
      const value = description.value.trim();
      if (!value || categoryManuallyChanged || (category.value && !suggestionSelected)) return;
      suggestionStatus.textContent = 'Checking a category suggestion…';
      try {
        const result = await api('/api/categorize', { method: 'POST', body: { description: value } });
        const match = (state.meta?.categories || []).find((item) => item.toLowerCase() === String(result.category || '').toLowerCase());
        if (match && !categoryManuallyChanged && dialog.open) {
          category.value = match; suggestionSelected = true;
          suggestionStatus.textContent = `Suggested: ${match} · choose another category any time.`;
        } else suggestionStatus.textContent = result.category ? `Suggested: ${result.category}; it can still be changed.` : 'Choose a category or leave it blank for an automatic suggestion.';
      } catch (_error) {
        suggestionStatus.textContent = 'Suggestion unavailable; you can choose a category yourself.';
      }
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault(); error.classList.remove('visible');
      const numericAmount = Number(amount.value);
      if (!description.value.trim()) { error.textContent = 'Enter a description.'; error.classList.add('visible'); description.focus(); return; }
      if (!Number.isFinite(numericAmount) || numericAmount <= 0) { error.textContent = 'Enter an amount greater than zero.'; error.classList.add('visible'); amount.focus(); return; }
      if (!date.value) { error.textContent = 'Choose a transaction date.'; error.classList.add('visible'); date.focus(); return; }
      const body = { description: description.value.trim(), amount: numericAmount, transaction_date: date.value, transaction_type: type.value, category: suggestionSelected && !categoryManuallyChanged ? '' : category.value, merchant: merchant.value.trim(), notes: notes.value.trim() };
      save.disabled = true; save.textContent = 'Saving…';
      try {
        await api(editing ? `/api/transactions/${encodeURIComponent(transaction.id)}` : '/api/transactions', { method: editing ? 'PUT' : 'POST', body });
        dialog.close();
        await refreshAfterMutation(editing ? 'Transaction updated.' : 'Transaction added.');
      } catch (caught) {
        error.textContent = readableError(caught); error.classList.add('visible'); save.disabled = false; save.textContent = editing ? 'Save changes' : 'Add transaction';
      }
    });
    openDialog(editing ? 'Edit transaction' : 'Add a transaction', editing ? 'Update the details you want to keep.' : 'Add a record to your local monthly picture.', form);
  }
  async function deleteTransaction(transaction) {
    if (!window.confirm(`Delete “${transaction.description}” (${fmtMoney(transaction.amount)})? This cannot be undone.`)) return;
    try {
      await api(`/api/transactions/${encodeURIComponent(transaction.id)}`, { method: 'DELETE' });
      await refreshAfterMutation('Transaction deleted.');
    } catch (error) { toast(readableError(error), 'error'); }
  }

  async function loadBudgets(requestId) {
    const data = await api(`/api/budgets?${getPeriodQuery()}`);
    if (requestId !== pageRequestGeneration || state.page !== 'budgets') return false;
    const root = el('div', 'page-section');
    const toolbar = el('div', 'toolbar');
    toolbar.append(el('span', 'page-statline', `Budget limits for ${fmtPeriod(state.period)} are compared with recorded expenses.`));
    const spacer = el('span', 'toolbar-spacer');
    toolbar.append(spacer, button('＋ Add budget', 'button-primary', () => openBudgetDialog()));
    root.append(toolbar);
    const budgets = Array.isArray(data.items) ? data.items : [];
    if (!budgets.length) root.append(emptyState('No budget set for this month', 'Create an overall or category budget. Spendwise will compare it with recorded expenses.', '⌑'));
    else {
      const grid = el('div', 'budget-cards');
      budgets.forEach((budget) => grid.append(renderBudgetCard(budget)));
      root.append(grid);
    }
    if (requestId !== pageRequestGeneration || state.page !== 'budgets') return false;
    setReady(root);
    return true;
  }
  function renderBudgetCard(budget) {
    const card = el('article', 'budget-card');
    const head = el('div', 'budget-card-head');
    const title = el('div'); title.append(el('div', 'budget-card-title', budget.category), el('div', 'budget-period', fmtPeriod(budget.period)));
    const menu = el('div', 'budget-menu');
    menu.append(textAction('Edit', () => openBudgetDialog(budget), 'edit budget'), textAction('Delete', () => deleteBudget(budget), 'delete budget', true));
    head.append(title, menu);
    const spent = el('div', 'budget-card-amount');
    spent.append(document.createTextNode(fmtMoney(budget.spent, 0)), el('small', '', ` spent of ${fmtMoney(budget.limit, 0)}`));
    card.append(head, spent);
    const meta = el('div', 'budget-card-meta');
    meta.append(el('span', '', budget.status === 'exceeded' ? `${fmtMoney(Math.abs(safeNumber(budget.remaining)), 0)} over limit` : `${fmtMoney(budget.remaining, 0)} remaining`), el('span', '', `${Math.round(safeNumber(budget.percent))}% used`));
    card.append(meta, progressBar(budget.percent, budget.status));
    if (budget.status === 'exceeded') card.append(el('div', 'budget-card-alert', 'Spending is above this limit.'));
    else if (budget.status === 'warning') card.append(el('div', 'budget-card-alert', 'Approaching this budget limit.'));
    return card;
  }
  function openBudgetDialog(budget = null) {
    const editing = Boolean(budget);
    const form = el('form', 'form-grid');
    const period = el('input', 'form-field'); period.type = 'month'; period.required = true; period.value = budget?.period || state.period; period.disabled = editing;
    const choices = [{ label: 'Overall', value: 'Overall' }, ...(state.meta?.categories || []).map((value) => ({ label: value, value }))];
    const category = makeSelect('Budget category', choices, budget?.category || 'Overall', 'form-field'); category.disabled = editing;
    const limit = el('input', 'form-field'); limit.type = 'number'; limit.min = '0.01'; limit.step = '0.01'; limit.inputMode = 'decimal'; limit.required = true; limit.placeholder = '0.00'; limit.value = budget ? String(Number(budget.limit)) : '';
    const error = el('div', 'form-error'); error.setAttribute('role', 'alert');
    const actions = el('div', 'dialog-actions');
    const cancel = button('Cancel', 'button-quiet', () => dialog.close());
    const save = el('button', 'button button-primary', editing ? 'Update budget' : 'Create budget'); save.type = 'submit';
    actions.append(cancel, save);
    addFormField(form, 'Month', period);
    addFormField(form, 'Applies to', category);
    addFormField(form, 'Monthly limit (₹)', limit, { full: true, help: 'Your limit is compared with actual expenses, not income.' });
    form.append(error, actions);
    form.addEventListener('submit', async (event) => {
      event.preventDefault(); error.classList.remove('visible');
      if (!/^\d{4}-\d{2}$/.test(period.value)) { error.textContent = 'Choose a valid month.'; error.classList.add('visible'); period.focus(); return; }
      const numericLimit = Number(limit.value);
      if (!Number.isFinite(numericLimit) || numericLimit <= 0) { error.textContent = 'Enter a budget limit greater than zero.'; error.classList.add('visible'); limit.focus(); return; }
      save.disabled = true; save.textContent = 'Saving…';
      try {
        await api('/api/budgets', { method: 'POST', body: { period: period.value, category: category.value, limit: numericLimit } });
        state.period = period.value; periodInput.value = state.period; dialog.close();
        await refreshAfterMutation(editing ? 'Budget updated.' : 'Budget saved.');
      } catch (caught) { error.textContent = readableError(caught); error.classList.add('visible'); save.disabled = false; save.textContent = editing ? 'Update budget' : 'Create budget'; }
    });
    openDialog(editing ? 'Update budget' : 'Set a monthly budget', 'Choose a month and an overall or category limit.', form);
  }
  async function deleteBudget(budget) {
    if (!window.confirm(`Delete the ${budget.category} budget for ${fmtPeriod(budget.period)}? This cannot be undone.`)) return;
    try {
      await api(`/api/budgets/${encodeURIComponent(budget.id)}`, { method: 'DELETE' });
      await refreshAfterMutation('Budget deleted.');
    } catch (error) { toast(readableError(error), 'error'); }
  }

  async function loadInsights(requestId) {
    const results = await Promise.allSettled([
      api(`/api/analysis/anomalies?${getPeriodQuery()}`),
      api(`/api/analysis/forecast?${getPeriodQuery()}`)
    ]);
    if (requestId !== pageRequestGeneration || state.page !== 'insights') return false;
    const root = el('div', 'page-section');
    const grid = el('div', 'insight-layout');
    const anomaliesPanel = panel('Unusual transactions', 'Candidates flagged from recorded transactions');
    if (results[0].status === 'fulfilled') anomaliesPanel.section.append(renderAnomalies(results[0].value));
    else anomaliesPanel.section.append(el('div', 'error-state', readableError(results[0].reason)));
    const forecastPanel = panel('Next-month outlook', 'Historical signal, not a guaranteed outcome');
    if (results[1].status === 'fulfilled') forecastPanel.section.append(renderForecast(results[1].value));
    else forecastPanel.section.append(el('div', 'error-state', readableError(results[1].reason)));
    grid.append(anomaliesPanel.section, forecastPanel.section); root.append(grid);
    const note = el('div', 'assistant-context'); note.append(el('span', 'local-dot'), document.createTextNode('Analysis uses only stored transaction data. Estimates and flags may be imperfect.'));
    root.append(note);
    if (requestId !== pageRequestGeneration || state.page !== 'insights') return false;
    setReady(root);
    return true;
  }
  function renderAnomalies(result) {
    const wrap = el('div');
    if (result.method) wrap.append(el('div', 'panel-subtitle', `Method · ${result.method}`));
    if (result.note) wrap.append(el('p', 'example-intro', result.note));
    const items = Array.isArray(result.items) ? result.items : [];
    if (!items.length) { wrap.append(emptyState('No unusual transactions found', 'No candidates were flagged in the selected month. This does not guarantee every unusual item was detected.', '✓')); return wrap; }
    const list = el('div', 'anomaly-list');
    items.forEach((item) => {
      const row = el('article', 'anomaly-item'); const main = el('div', 'anomaly-main');
      const title = el('div', 'anomaly-title', item.description || 'Transaction');
      if (item.is_demo) title.append(el('span', 'demo-badge', 'SYNTHETIC'));
      main.append(title, el('div', 'anomaly-meta', `${item.category || 'Uncategorised'} · ${fmtDate(item.transaction_date)}`), el('div', 'anomaly-reason', item.reason || 'Flagged for review.'));
      row.append(main, el('div', 'anomaly-amount', fmtMoney(item.amount)));
      list.append(row);
    });
    wrap.append(list); return wrap;
  }
  function renderForecast(result) {
    const wrap = el('div');
    const highlight = el('div', 'forecast-highlight');
    highlight.append(el('div', 'forecast-tag', 'Estimate · not actual spending'));
    if (result.prediction === null || result.prediction === undefined) highlight.append(el('div', 'forecast-value', 'Not enough history'));
    else highlight.append(el('div', 'forecast-value', fmtMoney(result.prediction, 0)));
    highlight.append(el('div', 'forecast-date', result.target_period ? `Potential expenses for ${fmtPeriod(result.target_period)}` : 'Target month unavailable'));
    if (result.range && result.range.low !== null && result.range.high !== null) highlight.append(el('div', 'forecast-date', `Indicative range · ${fmtMoney(result.range.low, 0)} – ${fmtMoney(result.range.high, 0)}`));
    if (result.history_months !== undefined) highlight.append(el('div', 'forecast-date', `${safeNumber(result.history_months)} complete historical ${safeNumber(result.history_months) === 1 ? 'month' : 'months'} used`));
    wrap.append(highlight);
    if (result.history?.length) {
      wrap.append(el('div', 'panel-subtitle', 'Completed-month history'));
      const chart = createTrendChart(result.history.map((item) => ({ period: item.period, expenses: item.expenses, income: 0 })), 150);
      chart.classList.add('history-chart'); wrap.append(chart);
    } else wrap.append(el('div', 'panel-subtitle', 'No completed-month history was available.'));
    if (result.method) wrap.append(el('p', 'forecast-note', `Method · ${result.method}`));
    if (result.note) wrap.append(el('p', 'forecast-note', result.note));
    return wrap;
  }

  const exampleQuestions = [
    'How much did I spend this month?',
    'Compare my spending with last month',
    'Why has food spending increased?',
    'Am I within my budget?',
    'Find unusual transactions',
    'Predict my expenses for next month',
    'Suggest ways to save money'
  ];
  function renderAssistant() {
    setPageHeading();
    pageContent.setAttribute('aria-busy', 'false');
    const root = el('div', 'page-section');
    const layout = el('div', 'assistant-layout');
    const chat = el('section', 'panel assistant-panel');
    const top = el('div', 'assistant-top');
    top.append(el('div', 'assistant-avatar', 'S'));
    const identity = el('div'); identity.append(el('strong', '', 'Spendwise analysis agent'), el('span', '', 'Offline · evidence-led · non-mutating'));
    top.append(identity); chat.append(top);
    const conversation = el('div', 'conversation'); conversation.setAttribute('aria-live', 'polite');
    if (!state.conversation.length) {
      const welcome = el('div', 'chat-message');
      welcome.append(el('span', 'chat-avatar', 'S'), el('div', 'chat-bubble', 'Ask a supported question about your spending, budget, unusual transactions, or historical patterns. I’ll show the intent and tools used, and I’ll say when the data is not enough.'));
      conversation.append(welcome);
    } else state.conversation.forEach((item) => conversation.append(renderChatMessage(item)));
    chat.append(conversation);
    const composer = el('div', 'composer');
    const form = el('form', 'question-form');
    const input = el('input', 'question-input'); input.type = 'text'; input.required = true; input.maxLength = 500; input.placeholder = 'Ask about this month’s spending…'; input.setAttribute('aria-label', 'Ask Spendwise a question');
    const send = el('button', 'button button-primary', 'Ask'); send.type = 'submit';
    form.append(input, send); composer.append(form, el('div', 'composer-hint', `Using ${fmtPeriod(state.period)} · Answers are based on stored records only.`));
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const query = input.value.trim(); if (!query) return;
      state.conversation.push({ role: 'user', query });
      const requestId = ++assistantRequestId;
      state.conversation.push({ role: 'pending', requestId });
      renderAssistant();
      const current = $('.question-input'); if (current) current.focus();
      try {
        const result = await api('/api/agent/query', { method: 'POST', body: { query, period: state.period } });
        const pendingIndex = state.conversation.findIndex((item) => item.role === 'pending' && item.requestId === requestId);
        if (pendingIndex >= 0) state.conversation[pendingIndex] = { role: 'assistant', result };
      } catch (error) {
        const pendingIndex = state.conversation.findIndex((item) => item.role === 'pending' && item.requestId === requestId);
        if (pendingIndex >= 0) state.conversation[pendingIndex] = { role: 'error', answer: readableError(error) };
      }
      if (state.page === 'assistant') {
        renderAssistant();
        const newInput = $('.question-input'); if (newInput) newInput.focus();
      }
    });
    chat.append(composer);
    const side = el('aside', 'panel');
    side.append(el('h2', 'panel-title', 'Questions to get started'), el('p', 'example-intro', 'Examples supported by this local analysis agent. Tap one to send it as a question.'));
    const examples = el('div', 'example-list');
    exampleQuestions.forEach((question) => {
      const chip = el('button', 'example-chip', question); chip.type = 'button';
      chip.addEventListener('click', () => submitExample(question)); examples.append(chip);
    });
    side.append(examples);
    const context = el('div', 'assistant-context'); context.append(el('span', 'local-dot'), document.createTextNode('No external model or bank connection.')); side.append(context);
    layout.append(chat, side); root.append(layout); setReady(root);
    const conversationNode = $('.conversation'); if (conversationNode) conversationNode.scrollTop = conversationNode.scrollHeight;
  }
  function submitExample(question) {
    const input = $('.question-input');
    if (input) { input.value = question; const form = input.closest('form'); form.requestSubmit(); }
  }
  function renderChatMessage(item) {
    if (item.role === 'user') {
      const row = el('div', 'chat-message user'); row.append(el('div', 'chat-bubble', item.query)); return row;
    }
    const row = el('div', 'chat-message'); row.append(el('span', 'chat-avatar', 'S'));
    if (item.role === 'pending') { row.append(el('div', 'chat-bubble', 'Checking the relevant records…')); return row; }
    if (item.role === 'error') { row.append(el('div', 'chat-bubble', item.answer)); return row; }
    const result = item.result || {};
    const bubble = el('div', 'chat-bubble', result.answer || 'No answer was returned.');
    const details = el('details', 'trace-box'); details.open = true;
    details.append(el('summary', '', 'How this answer was reached'));
    const trace = el('div', 'trace-content');
    if (result.intent) trace.append(el('p', '', `Intent · ${result.intent}`));
    if (Array.isArray(result.tools)) { trace.append(el('p', '', 'Tools selected')); const tools = el('ul'); result.tools.forEach((tool) => tools.append(el('li', '', tool))); trace.append(tools); }
    if (Array.isArray(result.trace) && result.trace.length) {
      trace.append(el('p', '', 'Execution trace'));
      const steps = el('ul'); result.trace.forEach((step) => {
        const line = el('li');
        if (step.step) line.append(el('strong', '', `${step.step} · `));
        line.append(document.createTextNode(step.detail || '')); steps.append(line);
      }); trace.append(steps);
    }
    trace.append(el('p', result.verified ? 'trace-verified' : 'trace-warning', result.verified ? '✓ Results verified against the selected data.' : 'Results were not marked as verified.'));
    if (Array.isArray(result.warnings) && result.warnings.length) {
      trace.append(el('p', 'trace-warning', 'Notes and limitations'));
      const warnings = el('ul'); result.warnings.forEach((warning) => warnings.append(el('li', '', warning))); trace.append(warnings);
    }
    details.append(trace); bubble.append(details); row.append(bubble); return row;
  }

  $('#global-add').addEventListener('click', () => openTransactionDialog());
  $('.dialog-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('cancel', () => { dialogContent.replaceChildren(); });
  dialog.addEventListener('close', () => { dialogContent.replaceChildren(); });
  periodInput.addEventListener('change', () => {
    if (!/^\d{4}-\d{2}$/.test(periodInput.value)) return;
    state.period = periodInput.value;
    state.transactionPage = 1;
    loadCurrentPage();
  });
  async function start() {
    try {
      await refreshMeta();
      await loadCurrentPage();
    } catch (error) { showPageError(error, start); }
  }
  start();
})();
