# Spendwise PWA — where to go and how to use it

This guide describes the existing **web-installed Spendwise PWA**, not the separate Expo/React Native Mobile app. Open this task’s **Preview**, sign in, and start at Overview. The landing page is public and contains illustrative content only; your financial workspace is private to your verified account.

## The five-minute path

1. **Overview → How to use Spendwise → Add expense / income.** This opens the Transactions entry form. Enter a description, amount in rupees, date, Expense or Income, and category. Merchant and notes are optional. An empty category requests a keyword-based suggestion. Save the entry. It is saved locally first; watch its pending/synced label.
2. **Budgets → Add budget.** Choose a month and either Overall or a category, then enter a monthly limit. The card shows recorded expense, limit, percentage used and remaining amount. Income is not counted as spending. A warning appears at 80%; an over-limit state appears above the limit.
3. **Overview.** Your selected month’s Expenses, Income and Net balance appear at the top. Overall budget remaining appears when an Overall limit exists. Monthly movement, category totals and recent activity explain where the figures came from. Change the reporting month in the top bar. Transactions can also show all dates and filter by category/type.
4. **Ask Spendwise.** Type a supported question or choose an example. Read the answer, selected tools, verification label and “How this answer was reached.” Use Recent questions to reopen a saved summary. “Re-ask with current records” explicitly runs a fresh analysis.
5. **Account & Data → Device and sync.** Check the connection, changes waiting and last confirmed sync. Sync now pulls the server snapshot and sends pending edits. Resolve any visible conflicts instead of overwriting blindly. Download a private plaintext backup after pending edits are accepted.

## Navigation you can see

In a normal browser tab, the top navigation names **Overview, Transactions, Budgets, Insights, Ask Spendwise, Account & Data**. On a narrow screen the row scrolls horizontally; no More sheet hides half the screen.

In installed standalone PWA mode, tap the small **circular navigation button at the lower right**. A compact glass-style panel shows six icon destinations. Choose one to close it and move there. Tap outside, tap Close, or press Escape to dismiss it. There is no full-screen backdrop and the page does not become scroll-locked. Keyboard opening focuses a destination; Escape returns focus to the circular button.

## What is the “AI agent” actually doing?

The current assistant is a **deterministic, server-side, read-only financial tool agent**, not a running LLM. The graph understands supported intent/date/category patterns, selects a finite analysis tool, queries only the authenticated account’s saved records, checks the output and formats an evidence-backed answer. It does not connect to a bank, transfer money, change entries, or learn a general conversation memory.

Try these examples:

- “How much did I spend this month?”
- “How much did I spend on food this month?”
- “Compare my spending with last month.”
- “Am I within my budget?”
- “Find unusual transactions.”
- “Predict my expenses for next month.”

The assistant needs a connection. Sync your pending edits first; otherwise analysis uses the older server-saved records. Unsupported questions are clarified rather than answered with invented numbers. Forecasts are estimates, not promises, and can be unavailable with too little observed history.

**Recent questions are not multi-turn chat threads.** Each saved item contains its question, intent, tools, timestamp and at most 1,000 characters of the answer. Opening it shows the historical summary, not a recalculation. Re-ask uses current records and the currently selected month unless the question specifies another month. Server history is unavailable offline. This list belongs to your PWA account database, subject to the server-storage limitation below.

## Try the budget demo safely

For the complete example, use **Overview → Load sample workspace → confirm**. This loads fictional income, expenses and budgets into your account's saved dataset, so both Overview and Ask Spendwise can read it. In a clean November 2026 demo, income is ₹65,000, spending is ₹28,469, recorded net flow is ₹36,531 and the ₹36,000 overall budget has ₹7,531 left. Personal records, if present, are included alongside samples and change these totals. Net flow is income minus expenses, not your actual bank balance.

After you confirm, the dialog closes immediately and a status on the page shows when the server is still loading records. You can move to another page and return; progress, success or an error remains visible. The load button is disabled until the request finishes, so there is no need to confirm it twice.

Ask “How much did I earn this month?”, “How much did I spend this month?” or “What is my net balance this month?” to see the same saved data analyzed, then expand the tool trace. No paid LLM API is used for these answers. The public landing's November figures remain a clearly labelled fictional illustration, never a reading of your private account.

In **Budgets**, click **Try demo budget**, read the confirmation, then choose **Load sample demo**. Cancel changes nothing. This resets only existing synthetic rows and loads the established example dataset: seven months of sample transactions, plus current/previous-month budgets including ₹7,500 Food and ₹36,000 Overall limits. Matching personal budgets are skipped, including deleted personal budget identities; ordinary records remain untouched.

Cards show **SAMPLE**. The reporting month changes to the current month so the examples are easy to find. The demo needs an online account and no pending local edits. Samples participate in summaries and analysis alongside personal rows; this is not a separate sandbox inside your account. When finished, use **Account & Data → Synthetic demo data → Clear synthetic rows**, then confirm. That clears only synthetic records.

## Install it on a phone or computer

Use the full HTTPS app page in your browser, not an embedded preview frame. A saved checkpoint is not a published production address; publication remains a separate action.

- **Android / Chrome:** browser menu → Install app or Add to Home screen, then confirm the browser’s prompt.
- **iPhone / Safari:** Share → Add to Home Screen. Launch the new icon from the home screen.
- **Desktop Chrome / Edge:** use the install icon in the address bar or the browser’s Install option.

The app manifest requests standalone display, and its service worker caches the compiled app assets. After a successful online visit and account snapshot, local transactions/budgets can be available offline. Browser storage eviction can remove cached data. The app’s cache and downloaded JSON backups are not encrypted by this app. Actual phone installation, camera/OCR and real browser OAuth behavior have not been verified by the synthetic mockup checks.

The latest real-worker Chromium checks now confirm offline deep reload, cached fonts/styles/lazy pages, explicit offline workspace access, retained queued edits and one successful sync on reconnection using a disposable synthetic account. The live HTTPS Preview also registered its worker and cached all 42 assets. These are browser checks, not a physical phone-install certification. The iOS help dialog was tested through emulation; its actual Safari installation must still be completed on your device.

## Phone + computer sync — the honest boundary

Use **the same PWA address and the same verified account** on both devices. A local edit enters that account’s IndexedDB outbox. On connection, it is sent with a stable operation ID; the backend returns accepted revisions or explicit conflicts. On the other device, use Sync now, reopen the page or return the tab to the foreground to pull the account’s latest snapshot. There is no claim of continuous real-time push sync.

**The PWA’s managed durable database is now enabled with your explicit approval.** FastAPI uses the managed MySQL-compatible database over verified TLS, with account-scoped tables and no automatic sample seeding. Development and published servers use the same project database, rather than a container-local SQLite copy. “Up to date” still means the server accepted a sync; it is not an independent backup or a tested disaster-recovery guarantee. Keep private downloaded backups. The old staged SQLite copy was preserved privately, not migrated, merged or claimed by an account. New managed storage starts with an empty financial workspace; existing browser outbox operations can sync under their verified account, but no bulk legacy import was performed.

The **native Mobile app is separate**: it has a separate project and managed database. Installing the PWA does not install the native app. Signing into both does not automatically merge or sync their records. No native installation/release binary has been verified.

Managed storage passed an exact synthetic-marker test across a genuine backend-process replacement; the marker was removed afterwards. A real published redeploy has not been tested because this project has not been published and separate private-publication permission is pending. Automatic publishing remains off. See `test-results.md` for the current evidence, rather than treating historical mockups as storage or deployment proof.

## Receipt camera, device GPU and cloud models

This PWA update does **not** add an on-device LLM, device-GPU inference, camera receipt extraction or cloud receipt-photo transmission. A device’s GPU is compute hardware; it is not itself an LLM. Device-local inference requires a compatible model, runtime and supported hardware. A cloud LLM instead sends selected inputs to a server; it does not normally use your phone’s GPU.

The separate native app contains a receipt capture/local ML Kit OCR flow in source, but physical-device OCR is unverified and it is not an on-device generative LLM. Before adding a cloud receipt model, choose the intended privacy/data path explicitly. No receipt photos were silently sent to one during this work.

## How the revised PWA was built

React/TypeScript/Vite renders the pages, with existing shadcn-style components, Motion transitions, dotted display lettering and legible financial text. Display-mode detection selects top links versus the installed bubble. FastAPI/SQLAlchemy continues to enforce server-derived account ownership. The new bounded history read exposes existing account-owned AgentRun rows; it does not add a model or synthetic chat history. The demo uses the existing confirmed seed service. Local edits continue through the account-partitioned IndexedDB outbox and retry-safe sync protocol.

The accompanying mockup images render this application with **synthetic-only data and test-only authentication**. They show the actual implementation, not a promise that real OAuth, physical installation, durability or native-app sharing has been verified.
