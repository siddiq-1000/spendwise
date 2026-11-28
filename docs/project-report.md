# Spendwise — Smart Expense Management Agent
## CIA-3 Project Report and Assignment Alignment

**Course:** BTAM531 — Artificial Intelligence  
**Assessment:** Practical / Software Development Assignment — 10 marks  
**Student name:** ______________________________  
**Register number:** ___________________________  
**Department / section:** _______________________  
**GitHub repository:** Pending authorized connection; insert the accessible repository URL before submission  
**Report updated:** 29 November 2026 (28 November UTC)  
**Assignment deadline:** 7 December 2026

> Current implementation report, not a grade guarantee. Academic identity fields and the accessible GitHub repository link still require completion. Sample figures and screenshots are fictional demonstration data, not the student's personal finances.

## 1. What the teacher actually asked

The supplied, one-page **CIA-3.pdf**, titled “Design and Development of an Intelligent AI Agent,” asks the student to “design and develop a software-based Intelligent AI Agent using Python to solve a real-world problem of your choice.” It expects a functional agent demonstrating intelligent decision-making and problem-solving. Submission requires a working project, Python source code, a project report, working-application screenshots, and an accessible GitHub repository containing complete source. The student must explain the implementation in the viva.

The PDF gives a total of 10 marks, but no per-feature marks or detailed scoring rubric. It does **not** mandate a hosted LLM, LangGraph, Gemini, Next.js, Firebase or a particular database. The separately supplied `pasted_content.txt` is a more specific technology proposal/build specification, not another section of the teacher's PDF. This report distinguishes the official requirements from that proposed stack.

| Official requirement — PDF page 1 | Current evidence | Assessment |
| --- | --- | --- |
| Software-based project using Python | Python/FastAPI backend, agent and financial tools | Implemented |
| Real-world problem | Personal expense/income analysis and budget monitoring | Implemented |
| Functional intelligent agent | Request interpretation, goal/tool selection, tool execution, verification and grounded responses | Implemented within a finite rule-based scope; instructor acceptance is not guaranteed |
| Working project and Python source | Application source, dependency pins, documented setup, automated tests and a running development service | Implemented and tested; not a complete production security audit |
| Project report | This updated implementation report | Prepared; academic fields still need filling |
| Working-application screenshots | Current synthetic-data UI captures accompanying this report | Use the supplied current captures; older version-one screenshots are historical |
| Accessible, complete GitHub repository | Manus-managed checkpoint exists, but no confirmed accessible GitHub submission link | **Outstanding** |
| Student can explain it in the viva | Current viva guide and visible tool trace | Preparation material exists; the student's understanding must be demonstrated |

The correct conclusion is **not “everything is finished.”** The application demonstrates the core software/Python/tool-agent work, while the GitHub link, academic details and student's viva preparation remain submission responsibilities.

## 2. Problem and objectives

An expense register can list purchases without explaining where money went, whether a budget is being exceeded, or which transaction deserves review. Spendwise combines an account-owned register with an explainable financial-analysis agent. Users enter income and expense records, set monthly limits, review totals, compare periods, identify unusual spending and request estimates or saving prompts.

The agent must use recorded data rather than invent numbers. Its role is analysis, not bank access or money movement. Recorded net flow is income minus expenses for the selected month; it is **not** a bank balance, total wealth, cash already held or a statement of debt. Unrecorded transactions and opening balances are not inferred.

## 3. Actual technology and APIs

| Layer | Implemented technology | Responsibility |
| --- | --- | --- |
| Interface | React, TypeScript, Vite, Tailwind CSS | Landing, Overview, Transactions, Budgets, Insights, Ask Spendwise, Account & Data |
| Components/design | shadcn-style open components, Motion, D3-based Bklit charts, self-hosted Doto/Inter fonts | Accessible controls, restrained motion, dotted headings and readable financial figures |
| Server | Python 3.12, FastAPI, Uvicorn, Pydantic | API validation, authentication, serving built PWA assets |
| Storage | SQLAlchemy, PyMySQL, managed MySQL-compatible database over verified TLS | Account-scoped durable server records; SQLite fallback for isolated/staged use |
| Authentication | Manus OAuth/identity service and signed session JWTs | Verified sign-in and server-derived account ownership |
| Agent | Custom typed deterministic Python workflow | Understand → plan → execute → verify → respond |
| Analysis/ML | NumPy and scikit-learn | Robust statistics, IsolationForest screening and historical linear regression |
| Device/offline | Service worker, IndexedDB, account-partitioned outbox | Cached public shell/assets, local records, retry-safe reconnect sync |
| Tests | pytest, TestClient/httpx, TypeScript tests, isolated Chromium harnesses | Financial/agent/privacy/sync regressions and requested UI/offline evidence |

**Does it use APIs? Yes, but not a paid AI-model API.** The interface calls same-origin FastAPI endpoints, including `GET/POST /api/sync`, `POST /api/agent/query`, `GET /api/agent/history`, analysis, demo, CSV and backup/restore routes. The React Overview recalculates its displayed totals from the received account snapshot; the server also provides a dashboard endpoint.

The server calls the configured external identity provider for token exchange and verified identity lookup. It connects to managed SQL storage using a database driver; that is not an LLM service. Current financial answers do **not** call Gemini, OpenAI or another hosted language model. No bank/payment API, cloud receipt-photo analysis, on-device LLM or phone-GPU inference is implemented in this PWA.

Compared with the pasted stack proposal, the functionality largely overlaps, but the implementation is **not identical**: Vite rather than Next.js, a custom workflow rather than LangGraph, Manus OAuth rather than Firebase, managed MySQL-compatible storage rather than PostgreSQL, D3-based charts rather than Recharts, and NumPy/scikit-learn without Pandas. Keyword category suggestion is rule-based, not a learned classifier. These differences must be disclosed in the viva, rather than presenting proposal names as installed technologies.

## 4. Architecture and how the agent works

```text
User's supported question
       ↓
React PWA → POST /api/agent/query
       ↓
FastAPI authenticates account and validates inputs
       ↓
Understand → Plan → Execute tools → Verify → Respond
                         ↓
               SQLAlchemy account-scoped records
                         ↓
               Structured calculations / ML outputs
       ↓
Answer + intent + selected tools + execution trace + warnings
```

The environment consists of the user's saved transactions, budgets and question. Perception extracts a supported intent, period and optional category. Planning selects from a registered, finite tool set. Actions are read-only tool executions; their results are observations. Verification checks numeric validity, periods, arithmetic and data sufficiency. Response formatting uses the verified outputs, not free-form invented financial figures.

Source responsibilities: `app/agent/understand.py` parses supported vocabulary/months; `planner.py` selects goals/tools; `graph.py` orchestrates execution; `verifier.py` checks results; `response.py` formats grounded answers. `app/tools/financial.py` dispatches the tool registry, while `app/services/analytics.py` implements the calculations and ML methods. Authentication, account scoping and synchronization are separate modules.

For “What is my net balance this month?”, the agent selects `calculate_monthly_summary`, sums recorded income and expense rows for that account/month, verifies both totals and calculates income minus expenses in integer paise. The answer states that the result is not a bank balance. Category-specific spending questions remain expense-scoped. Unsupported time ranges or language receive clarification rather than an invented interpretation.

This is a **bounded symbolic/tool-using agent with statistical/ML analysis**, not a general conversational LLM. It is more than CRUD because the requested goal changes which analysis action executes and the output is checked before answering. It does not autonomously make purchases or edit records through chat. Each question is independent; Recent questions stores answer summaries, not multi-turn reasoning memory.

## 5. Sample data, earned/spent/net and how to demonstrate it

Open Preview, sign in, then use **Overview → Load sample workspace → confirm**. The action loads seven months of explicitly fictional recurring salary and expenses, plus current/previous-month budgets. It is not a fake screenshot painted over an empty database: the sample transactions are stored under the verified account and the agent queries those same records.

Loading is blocked offline or while pending local edits exist. It replaces only existing synthetic rows, preserves ordinary records and skips matching personal budgets. Samples participate in normal totals alongside any personal rows until **Account & Data → Clear synthetic rows → confirm**. Editing a sample into an ordinary record removes its demo marker, so it is subsequently preserved. Startup/login do not silently seed samples.

After confirmation, the dialog closes immediately instead of holding a modal overlay until saving and refreshing finish. A shared loading status remains available across page navigation, then shows success or an error. Repeat sample actions stay disabled while the request is pending; existing totals update only after the saved records are received.

For a **clean synthetic-only November 2026 example**, calculated from the actual seed:

| Figure | Amount | Meaning |
| --- | ---: | --- |
| Earned / recorded income | ₹65,000 | Fictional monthly salary |
| Spent / recorded expenses | ₹28,469 | Sum of the 10 November expense rows |
| Recorded net flow | ₹36,531 | ₹65,000 − ₹28,469, not money held in a bank |
| Overall monthly budget | ₹36,000 | Planned expense limit, not income |
| Budget remaining | ₹7,531 | ₹36,000 − ₹28,469 |

The November expense breakdown is Housing ₹12,680; Food ₹5,360; Utilities ₹2,999; Education ₹2,630; Shopping ₹2,050; Transport ₹1,200; Health ₹800; Entertainment ₹750. The clean dataset contains 77 transactions across May–November: 70 expense rows and 7 salary rows, plus up to 8 sample budgets. Counts in earlier days of another current month can be lower because future-dated sample purchases are omitted.

The public landing also shows a clearly labelled fictional November illustration with consistent earned/spent/net/budget figures. It never fetches private financial data or pretends those numbers belong to the visitor. Its chart remains an illustrative motif, not a live account chart.

In **Ask Spendwise**, try “How much did I earn this month?”, “How much did I spend this month?”, “What is my net balance this month?”, “Am I within my budget?”, “Compare my spending with last month” and “Predict my expenses for next month.” Expand “How this answer was reached” to explain goal recognition, tool execution and verification. Sync personal edits first; analysis uses server-saved records.

## 6. Calculations, intelligence and reliability

Money is stored as integer paise, not floating-point rupee amounts. Positive amount/date/category validation protects entry and imports. Expense totals exclude income. Monthly budgets compare only recorded expenses with the matching overall/category limit; warnings begin at 80% utilization. CSV import validates rows and returns errors; re-importing the same file is additive, not automatically deduplicated.

Category suggestions match transparent description keywords and can be corrected. For anomaly review, sufficient history enables IsolationForest over log-transformed expense amounts, combined with robust median/MAD evidence; sparse history uses a labelled fallback. A flag is a review prompt, not proof of fraud. Forecasting uses complete observed expense months and calendar-aware linear regression, with at least three complete months required. Its historical-residual range is not a calibrated confidence interval. Estimates cannot anticipate unrecorded purchases or changes in circumstances.

Authenticated owner scope applies to data, aggregates, analysis, history, demo actions, sync and recovery. A stale tab's expected-owner guard cannot reassign an old queue to another account. Stable operation IDs, server revisions and receipts prevent duplicate sync application and surface conflicts. A simultaneous-first-login creation race was corrected with rollback/read-back of the same verified account, without overwriting an existing account.

## 7. Offline, durable storage and privacy limits

The PWA caches the public shell and hashed assets, not private API responses in shared CacheStorage. IndexedDB stores each account's local snapshot and pending edits separately. Offline launch requires a previously loaded shell; private cached access requires explicit continuation. Offline edits retain their queue through reload and synchronize on reconnect. Online agent analysis and server question history require a connection.

The PWA's managed MySQL-compatible storage is enabled over verified TLS. A synthetic metadata marker survived a genuine managed backend-process replacement and was then removed. This proves a development restart, not an actual published-container redeploy, disaster recovery or provider backup retention. No published deployment exists yet; automatic publication remains off. The old SQLite/legacy records were preserved, not automatically migrated.

Browser cache eviction can remove local records or unsynced edits. Browser data and downloaded backups are not encrypted by this app; avoid shared unlocked profiles. Backups have an account binding and integrity checksum, but that checksum is not a digital signature. Online restore previews validation before an explicitly confirmed atomic replacement and retains a recovery snapshot. The separate native Mobile project has its own database; it does not automatically share records with this PWA.

## 8. Tests and current screenshots

The latest full suites pass **81 backend tests** and **20 frontend tests**. TypeScript checks, CLI Pyright (zero errors/warnings), Python compilation, dependency check, production build, generated worker syntax and Git whitespace checks pass. One upstream Starlette/AnyIO deprecation warning remains. New tests cover earnings/net arithmetic, negative flow, sample-to-agent agreement, simultaneous first-account creation, safe/public sample UI boundaries and immediate modal dismissal with persistent progress.

Earlier real-worker offline validation passed 17 runtime checks with two installation-platform caveats: cached shell/assets, explicit private offline continuation, failed offline financial fetch, retained queued edit and one successful reconnect sync. The earlier build cached 42 assets; the updated sample UI's build emits and precaches all 46 assets. The original offline receipt is evidence for its recorded build, not an assertion that every later artifact was rerun identically.

Current requested mockups are captured against a disposable SQLite backend with synthetic-only identity; financial/demo/agent endpoints run against that fixture. They are not photos of the student's account or physical-phone installation evidence. Do not substitute old version-one screenshots for the current submission. Refer to the accompanying current screenshot folder and its receipt for actual interaction outcomes; full limits remain in `docs/test-results.md`.

## 9. Run instructions and viva explanation

The repository README contains the complete setup: Python 3.12 virtual environment, pinned `requirements.txt`, Node 22.23.4/pnpm 11.25.0 locked frontend install and build, then the Python server. Real production sign-in needs the configured OAuth provider and HTTPS; isolated tests use test-only identities, never an application-runtime bypass. Managed development commands are platform-owned, not duplicate shell listeners.

A concise viva explanation is: “Spendwise is a Python, goal-directed expense-analysis agent. It perceives a supported question, chooses a read-only financial tool, executes it on the authenticated account's records, verifies the structured output and returns an evidence-backed answer with a visible trace. It combines deterministic planning with anomaly screening and historical regression; it is not a generative LLM.”

Demonstrate labelled samples, income/expense/net arithmetic, a budget warning, two different questions selecting different tools, the expanded trace, forecast limitations and the relevant source/test modules. The report and a working UI do not replace understanding the code.

## 10. Remaining submission work

Fill the academic identity fields and provide an accessible GitHub repository containing the complete source, dependency/lock files, run instructions, current report and screenshots. Verify the repository from the teacher's access context. The current Manus checkpoint is **not** that GitHub link. Repository connection/transfer remains a separate authorized action.

Physical phone installation, full real-OAuth/browser-cookie coverage, published redeploy and production security certification remain unverified. None is expressly required by the supplied PDF, but none should be claimed as delivered. If the teacher expects a generative LLM or specifically LangGraph despite the PDF's broad wording, clarify that expectation before adding another architecture or privacy path.

## Appendix — Current working-application evidence

The focused sample-workspace browser harness passed **23 checks with no failures** on the current build. Alongside the empty fixture, Cancel behavior, saved-data totals, responsive layout and grounded agent checks, it delayed forwarding the sample-reset request for 6.5 seconds and verified the confirmation closed before the server response, navigation still worked, progress persisted after a route change and only one reset request was sent. After the controlled wait, the request reached the real isolated backend and completed normally. Only online `GET /api/auth/me` was fulfilled for the synthetic fixture identity; sync, sample reset and agent endpoints ran against disposable SQLite. Service workers were blocked for these online checks, which are separate from the earlier real-worker offline suite and do not measure production database latency.

### A. Overview — saved fictional records

![Current Overview with sample salary, spending, net flow and budget remaining](screenshots/cia3-demo/01-sample-overview-desktop.png)

*Disposable synthetic account only. These cards are computed from saved records, not the visitor's real finances.*

### B. Agent — answer from the same records

![Current Ask Spendwise net-flow answer and expanded understand-plan-execute-verify-respond trace](screenshots/cia3-demo/03-agent-net-flow.png)

*The answer exposes `calculate_monthly_summary` and distinguishes recorded net flow from bank funds. Phone and landing-page screenshots are also included in `docs/screenshots/cia3-demo/`; `checks.json` records the exact observed outcomes.*

### C. Sample loading — usable while the request is pending

![Overview remains accessible with shared loading progress and no modal overlay](screenshots/cia3-demo/06-sample-load-progress.png)

*Captured after navigating to Transactions and back during a controlled 6.5-second request delay. The confirmation is already dismissed, navigation remains visible, and figures have not yet been replaced by sample totals. This isolated reproduction does not measure production latency.*
