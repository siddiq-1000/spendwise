import { ArrowDownRight, ArrowRight, ArrowUpRight, Bot, CircleDollarSign, CirclePlus, ShieldCheck, Smartphone, TrendingDown, Wallet } from "lucide-react";
import { Link } from "react-router-dom";
import { AreaChart, Area } from "@/components/charts/area-chart";
import { Grid } from "@/components/charts/grid";
import { XAxis } from "@/components/charts/x-axis";
import { ChartTooltip } from "@/components/charts/tooltip/chart-tooltip";
import { RingChart } from "@/components/charts/ring-chart";
import { Ring } from "@/components/charts/ring";
import { RingCenter } from "@/components/charts/ring-center";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionCard, EmptyState, SectionLink } from "@/components/Surface";
import { SampleWorkspace } from "@/components/SampleWorkspace";
import { useWorkspace } from "@/lib/workspace-context";
import { buildBudgetViews, deriveMonthlySummary, formatDate, formatPaise, monthLabel, shortMonthLabel, transactionPaise } from "@/lib/money";

const categoryColors = ["#347ca4", "#e7924c", "#4f8974", "#d66d61", "#75888f", "#6f7ba5", "#aa8066"];

function StatTile({ label, amount, foot, tone, icon: Icon }: {
  label: string;
  amount: string;
  foot: string;
  tone: "blue" | "orange" | "red" | "ink";
  icon: typeof Wallet;
}) {
  return (
    <article className={`stat-tile stat-${tone}`}>
      <div className="stat-label"><span className="stat-icon"><Icon size={16} strokeWidth={1.8} /></span><span>{label}</span></div>
      <strong className="stat-value">{amount}</strong>
      <span className="stat-foot">{foot}</span>
    </article>
  );
}

function TrendCard({ period, summary }: { period: string; summary: ReturnType<typeof deriveMonthlySummary> }) {
  const rows = summary.trend;
  const populated = rows.some((row) => row.expenses > 0 || row.income > 0);
  const data = rows.map((row) => {
    const [year, month] = row.period.split("-").map(Number);
    return { date: new Date(year, month - 1, 1), period: row.period, expenses: row.expenses, income: row.income };
  });
  return (
    <SectionCard title="Monthly movement" subtitle="Recorded expenses and income · current month is month to date" className="trend-card">
      <div className="chart-legend"><span><i className="legend-blue" /> Expenses</span><span><i className="legend-orange" /> Income</span></div>
      {populated ? (
        <div className="real-chart" role="img" aria-label="Recorded expenses and income by month. Read the month totals below the chart for exact values.">
          <AreaChart data={data} aspectRatio="2.15 / 1" animationDuration={680} margin={{ top: 18, right: 18, bottom: 28, left: 26 }}>
            <Grid horizontal numTicksRows={4} stroke="var(--chart-grid)" />
            <Area dataKey="expenses" fill="var(--chart-line-primary)" fillOpacity={0.16} stroke="var(--chart-line-primary)" strokeWidth={2.5} showLine />
            <Area dataKey="income" fill="var(--chart-line-secondary)" fillOpacity={0.07} stroke="var(--chart-line-secondary)" strokeWidth={2} showLine />
            <XAxis numTicks={6} labels={data.map((row) => shortMonthLabel(row.period))} tickMode="data" />
            <ChartTooltip datePillVariant="solid" />
          </AreaChart>
          <div className="chart-exact-values" aria-label="Exact monthly totals">
            {rows.map((row) => <div key={row.period}><span>{shortMonthLabel(row.period)}</span><strong>{formatPaise(Math.round(row.expenses * 100), true)}</strong><small>expenses</small></div>)}
          </div>
        </div>
      ) : (
        <EmptyState title="Your monthly trend starts here" description={`Add a transaction and recorded activity will appear for ${monthLabel(period)}. This preview uses no invented account figures.`} />
      )}
    </SectionCard>
  );
}

function BudgetPulse({ budgets }: { budgets: ReturnType<typeof buildBudgetViews> }) {
  const ringBudgets = budgets.filter((budget) => budget.category !== "Overall");
  const selected = (ringBudgets.length ? ringBudgets : budgets).slice(0, 4);
  const data = selected.map((budget, index) => ({
    label: budget.category,
    value: Math.min(budget.spent_paise / 100, budget.limit_paise / 100),
    maxValue: Math.max(1, budget.limit_paise / 100),
    color: budget.status === "exceeded" ? "#d4524c" : budget.status === "warning" ? "#e7924c" : categoryColors[index % categoryColors.length],
  }));
  return (
    <SectionCard title="Budget pulse" subtitle="Limits compared with recorded spending" action={<SectionLink to="/budgets">All budgets</SectionLink>} className="budget-pulse-card">
      {!selected.length ? (
        <EmptyState title="No limits set yet" description="Add a monthly budget to see how planned spending is tracking." icon="budget" action={<Link to="/budgets"><Button size="sm" variant="outline">Set a budget<ArrowRight size={14} /></Button></Link>} />
      ) : (
        <>
          <div className="ring-plot" aria-label="Nested rings compare spending with each selected budget limit">
            <RingChart data={data} size={190} baseInnerRadius={31} strokeWidth={11} ringGap={6}>
              {data.map((item, index) => <Ring key={item.label} index={index} lineCap="round" />)}
              <RingCenter defaultLabel="Budgeted spend" prefix="₹" formatOptions={{ notation: "compact", maximumFractionDigits: 0 }} />
            </RingChart>
          </div>
          <div className="budget-pulse-list">
            {selected.map((budget, index) => <div className="budget-pulse-row" key={budget.sync_id}>
              <span className="budget-pulse-dot" style={{ background: data[index]?.color }} />
              <span className="budget-pulse-name">{budget.category}</span>
              <span className="budget-pulse-numbers">{Math.round(budget.utilization)}% · {formatPaise(budget.remaining_paise, true)} left</span>
            </div>)}
          </div>
          <p className="chart-note">Rings show spend up to each limit. Text labels show any overage and exact remaining amounts.</p>
        </>
      )}
    </SectionCard>
  );
}

function CategoryMix({ categories }: { categories: ReturnType<typeof deriveMonthlySummary>["categories"] }) {
  const visible = categories.slice(0, 6);
  return (
    <SectionCard title="Where it went" subtitle="Share of recorded expenses in this month" className="category-card">
      {!visible.length ? <EmptyState title="Nothing categorized yet" description="Recorded expense categories will appear once you add a transaction." /> : (
        <div className="category-mix-list">
          {visible.map((item, index) => <div className="category-mix-row" key={item.category}>
            <div className="category-mix-top"><span><i style={{ background: categoryColors[index % categoryColors.length] }} />{item.category}</span><strong>{formatPaise(item.amount, true)} <small>{Math.round(item.percent)}%</small></strong></div>
            <div className="category-track"><span style={{ width: `${Math.min(100, item.percent)}%`, background: categoryColors[index % categoryColors.length] }} /></div>
          </div>)}
        </div>
      )}
    </SectionCard>
  );
}

function RecentActivity() {
  const workspace = useWorkspace();
  const current = workspace.transactions
    .filter((item) => item.transaction_date.startsWith(workspace.period))
    .sort((a, b) => b.transaction_date.localeCompare(a.transaction_date) || String(b.sync_id).localeCompare(String(a.sync_id)))
    .slice(0, 6);
  return (
    <SectionCard title="Recent activity" subtitle="Your most recent entries for this month" action={<SectionLink to="/transactions">Open register</SectionLink>} className="recent-card">
      {!current.length ? <EmptyState title="A clear page" description="Transactions you add will show up here. They remain private to your account." /> : (
        <div className="recent-list">
          {current.map((item) => {
            const pending = workspace.pendingOperations.some((operation) => operation.sync_id === item.sync_id);
            return <article className="recent-row" key={item.sync_id}>
              <span className={`transaction-icon transaction-icon-${item.transaction_type}`} aria-hidden="true">{item.transaction_type === "income" ? <ArrowDownRight size={17} /> : <ArrowUpRight size={17} />}</span>
              <span className="recent-main"><strong>{item.description}</strong><small>{item.category || "Uncategorised"} · {formatDate(item.transaction_date)}{item.is_demo ? " · SAMPLE" : ""}</small></span>
              <span className="recent-amount-block"><strong className={item.transaction_type === "income" ? "amount-income" : ""}>{item.transaction_type === "income" ? "+" : "−"}{formatPaise(transactionPaise(item))}</strong>{pending && <small className="sync-inline">On this device</small>}</span>
            </article>;
          })}
        </div>
      )}
    </SectionCard>
  );
}

export function OverviewPage() {
  const workspace = useWorkspace();
  const summary = deriveMonthlySummary(workspace.transactions, workspace.period);
  const budgetViews = buildBudgetViews(workspace.budgets, workspace.transactions, workspace.period);
  const overall = budgetViews.find((budget) => budget.category === "Overall");
  const changeText = summary.changePercent === null
    ? "No previous month baseline"
    : `${Math.abs(summary.changePercent).toFixed(1)}% ${summary.changePercent > 0 ? "above" : summary.changePercent < 0 ? "below" : "unchanged from"} prior month`;
  const recordFreshness = workspace.offlineOnly || !workspace.online ? "Saved copy on this device" : workspace.lastSyncedAt ? `Server copy · ${new Date(workspace.lastSyncedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "Waiting for first account sync";

  return (
    <div className="page-stack">
      <section className="quick-start-guide" aria-label="How to use Spendwise">
        <header><h2>How to use Spendwise</h2><p>Start with an entry. Your summaries update here.</p></header>
        <div className="quick-start-steps">
          <Link to="/transactions?add=expense"><span className="quick-step-number">01</span><CirclePlus size={18} /><div><strong>Add expense / income</strong><small>Transactions → Add transaction</small></div><ArrowRight size={14} /></Link>
          <Link to="/budgets"><span className="quick-step-number">02</span><Wallet size={18} /><div><strong>Set or try a budget</strong><small>Monthly limits, or confirmed samples</small></div><ArrowRight size={14} /></Link>
          <Link to="/assistant"><span className="quick-step-number">03</span><Bot size={18} /><div><strong>Ask Spendwise</strong><small>Answers + recent-question list</small></div><ArrowRight size={14} /></Link>
          <Link to="/account#device-sync"><span className="quick-step-number">04</span><Smartphone size={18} /><div><strong>Install & check sync</strong><small>Same PWA, same account on both devices</small></div><ArrowRight size={14} /></Link>
        </div>
      </section>
      <SampleWorkspace />
      <div className="workspace-context-strip"><span className="context-mark"><CircleDollarSign size={15} /></span><span>Full account history · figures recomputed from this device’s latest snapshot</span><Badge variant="outline" className="freshness-badge">{recordFreshness}</Badge></div>
      <section className="stats-grid" aria-label={`${monthLabel(workspace.period)} financial totals`}>
        <StatTile label="Expenses" amount={formatPaise(summary.expenses, true)} foot={changeText} tone="blue" icon={TrendingDown} />
        <StatTile label="Income" amount={formatPaise(summary.income, true)} foot="Recorded income for selected month" tone="orange" icon={ArrowDownRight} />
        <StatTile label="Net balance" amount={formatPaise(summary.balance, true)} foot="Income minus expenses · not a bank balance" tone={summary.balance < 0 ? "red" : "ink"} icon={CircleDollarSign} />
        <StatTile label="Budget remaining" amount={overall ? formatPaise(overall.remaining_paise, true) : "—"} foot={overall ? `of ${formatPaise(overall.limit_paise, true)} overall limit` : "No overall limit recorded"} tone="ink" icon={Wallet} />
      </section>

      <div className="overview-primary-grid"><TrendCard period={workspace.period} summary={summary} /><BudgetPulse budgets={budgetViews} /></div>
      <div className="overview-lower-grid"><CategoryMix categories={summary.categories} /><RecentActivity /></div>
      <div className="overview-footnote"><ShieldCheck size={14} /><span>Recorded totals come from your own synced or cached transaction records. Estimates appear separately in Insights.</span><Link to="/insights">Review insights <ArrowRight size={13} /></Link></div>
    </div>
  );
}
