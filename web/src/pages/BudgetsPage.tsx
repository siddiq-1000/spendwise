import { useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, CirclePlus, FlaskConical, Pencil, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { SavingsGoalsPanel } from "@/components/SavingsGoalsPanel";
import { EmptyState } from "@/components/Surface";
import { useWorkspace } from "@/lib/workspace-context";
import { buildBudgetViews, decimalAmountFromPaise, formatPaise, monthKey, monthLabel, parseMoneyInput } from "@/lib/money";
import type { BudgetRecord } from "@/lib/types";

const categories = ["Overall", "Food", "Transport", "Shopping", "Education", "Housing", "Utilities", "Health", "Entertainment", "Other"];

function BudgetEditor({ open, onOpenChange, record, onSaved }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  record: BudgetRecord | null;
  onSaved: (message: string) => void;
}) {
  const workspace = useWorkspace();
  const [period, setPeriod] = useState(workspace.period);
  const [category, setCategory] = useState("Overall");
  const [limit, setLimit] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPeriod(record?.period ?? workspace.period);
    setCategory(record?.category ?? "Overall");
    setLimit(record ? decimalAmountFromPaise(record.limit_paise) : "");
    setError(null);
  }, [open, record, workspace.period]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(null);
    const limitPaise = parseMoneyInput(limit);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) { setError("Choose a valid budget month."); return; }
    if (!limitPaise) { setError("Enter a positive limit with no more than two decimal places."); return; }
    if (!record && workspace.budgets.some((item) => !item.is_deleted && item.period === period && item.category === category)) {
      setError("A budget already exists for that month and category. Edit its limit instead of adding a duplicate."); return;
    }
    if (!record && workspace.pendingOperations.some((operation) => operation.entity === "budget" && operation.action === "delete" && (operation.data as { period?: string; category?: string }).period === period && (operation.data as { category?: string }).category === category)) {
      setError("A budget with that identity is still waiting for its delete to sync. Reconnect before creating another one."); return;
    }
    setSaving(true);
    try {
      if (record) await workspace.updateBudgetLimit(record, decimalAmountFromPaise(limitPaise));
      else await workspace.addBudget({ period, category, limit: decimalAmountFromPaise(limitPaise) });
      if (!record) workspace.setPeriod(period);
      onOpenChange(false);
      onSaved(record ? "Budget limit saved on this device." : "Budget saved on this device.");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "This budget could not be saved locally."); }
    finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="dialog-content">
        <DialogHeader><DialogTitle>{record ? "Edit budget limit" : "Set a monthly budget"}</DialogTitle><DialogDescription>{record ? "Budget identity stays unchanged. Only its rupee limit can be edited." : "Choose one month and one category for this limit."}</DialogDescription></DialogHeader>
        <form className="form-grid" onSubmit={(event) => void submit(event)}>
          {record ? (
            <div className="fixed-budget-identity"><span><small>MONTH</small><strong>{monthLabel(record.period)}</strong></span><span><small>APPLIES TO</small><strong>{record.category}</strong></span></div>
          ) : <>
            <div><Label htmlFor="budget-period">Month</Label><Input id="budget-period" type="month" value={period} onChange={(event) => setPeriod(event.target.value)} required /></div>
            <div><Label htmlFor="budget-category">Applies to</Label><select id="budget-category" className="field-select" value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option key={item} value={item}>{item}</option>)}</select></div>
          </>}
          <div className="form-field-full"><Label htmlFor="budget-limit">Monthly limit (₹)</Label><Input id="budget-limit" type="text" inputMode="decimal" maxLength={13} value={limit} onChange={(event) => setLimit(event.target.value)} placeholder="0.00" required /><small className="field-note">Compared with recorded expenses, not income.</small></div>
          {error && <p className="inline-error form-field-full" role="alert">{error}</p>}
          <DialogFooter className="form-field-full dialog-actions"><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? "Saving…" : record ? "Save limit" : "Create budget"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function BudgetsPage() {
  const workspace = useWorkspace();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<BudgetRecord | null>(null);
  const [deleting, setDeleting] = useState<BudgetRecord | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [demoConfirm, setDemoConfirm] = useState(false);
  const demoDisabled = !workspace.online || workspace.offlineOnly || workspace.pendingOperations.length > 0 || workspace.demoAction?.phase === "loading";
  const budgets = buildBudgetViews(workspace.budgets, workspace.transactions, workspace.period);
  const sumLimits = budgets.filter((item) => item.category !== "Overall").reduce((total, item) => total + item.limit_paise, 0);
  const sumSpent = budgets.filter((item) => item.category !== "Overall").reduce((total, item) => total + item.spent_paise, 0);

  const openNew = () => { setEditing(null); setEditorOpen(true); setNotice(null); };
  const openEdit = (record: BudgetRecord) => { setEditing(record); setEditorOpen(true); setNotice(null); };
  const remove = async () => {
    if (!deleting) return;
    await workspace.deleteBudget(deleting);
    setNotice(`The ${deleting.category} budget delete is queued on this device until sync is accepted.`);
    setDeleting(null);
  };
  const tryDemo = async () => {
    setDemoConfirm(false);
    try {
      const count = await workspace.resetDemo(false);
      workspace.setPeriod(monthKey());
      setNotice(`${count} synthetic example rows loaded. Sample budgets are marked SAMPLE. Personal records were preserved; totals include both sample and personal expenses until you clear samples.`);
    } catch {
      // Shared workspace status preserves progress/errors after this route changes.
    }
  };

  return (
    <div className="page-stack">
      <div className="page-action-row"><p className="page-statline">Limits for {monthLabel(workspace.period)} · recorded expenses only</p><div className="budget-action-buttons"><Button variant="outline" disabled={demoDisabled} onClick={() => setDemoConfirm(true)}><FlaskConical size={16} />Try demo budget</Button><Button onClick={openNew}><CirclePlus size={16} />Add budget</Button></div></div>
      <section className="demo-budget-strip" aria-label="Sample budget explanation"><div><strong>A quick tour, using sample records.</strong><p>Try a ₹7,500 Food limit, ₹36,000 overall limit and sample expenses. Matching personal budgets stay unchanged. Samples affect totals; <Link to="/account">clear synthetic rows in Account & Data</Link> when finished.</p>{demoDisabled && workspace.demoAction?.phase !== "loading" && <p>Connect and sync or resolve all pending edits before loading samples.</p>}{workspace.demoAction && <p className={`demo-action-status demo-action-${workspace.demoAction.phase}`} role={workspace.demoAction.phase === "error" ? "alert" : "status"}>{workspace.demoAction.message}</p>}</div></section>
      {notice && <div className="inline-success"><span className="notice-mark">✓</span>{notice}</div>}
      {budgets.length > 0 && <section className="budget-summary-strip"><div><small>VISIBLE CATEGORY LIMITS</small><strong>{formatPaise(sumLimits, true)}</strong><span>Overall limits are shown separately.</span></div><div><small>SPENT AGAINST THESE LIMITS</small><strong>{formatPaise(sumSpent, true)}</strong><span>A record may also be counted in an overall limit.</span></div><div><small>ATTENTION</small><strong>{budgets.filter((item) => item.status !== "safe").length} <em>{budgets.filter((item) => item.status !== "safe").length === 1 ? "limit" : "limits"}</em></strong><span>Thresholds are labelled below.</span></div></section>}
      {budgets.length ? (
        <div className="budget-grid">
          {budgets.map((budget) => {
            const pending = workspace.pendingOperations.some((operation) => operation.sync_id === budget.sync_id);
            const over = budget.remaining_paise < 0;
            return (
              <article key={budget.sync_id} className={`budget-card budget-${budget.status}`}>
                <div className="budget-card-top"><div><span className="budget-card-period">{budget.category === "Overall" ? "ALL CATEGORIES" : "CATEGORY LIMIT"} {budget.is_demo && <span className="sample-badge">SAMPLE</span>}</span><h2>{budget.category}</h2><p>{monthLabel(budget.period)}</p></div><span className={`budget-state state-${budget.status}`}>{budget.status === "safe" ? "On track" : budget.status === "warning" ? "Near limit" : "Over limit"}</span></div>
                <div className="budget-actual"><strong>{formatPaise(budget.spent_paise, true)}</strong><span>of {formatPaise(budget.limit_paise, true)}</span></div>
                <Progress value={Math.min(100, Math.max(0, budget.utilization))} aria-label={`${budget.category} budget ${Math.round(budget.utilization)} percent used`} className={`budget-progress progress-${budget.status}`} />
                <div className="budget-progress-caption"><span>{Math.round(budget.utilization)}% used</span><span>{over ? `${formatPaise(Math.abs(budget.remaining_paise), true)} over limit` : `${formatPaise(budget.remaining_paise, true)} remaining`}</span></div>
                {budget.status !== "safe" && <p className={`budget-attention attention-${budget.status}`}><AlertTriangle size={14} />{budget.status === "warning" ? "At least 80% of this limit is used." : "Recorded spending has passed this limit."}</p>}
                <div className="budget-card-footer"><span className={`local-sync-mark ${pending ? "local-sync-pending" : ""}`}><i />{pending ? "Saved on device" : "Synced"}</span><span><Button size="sm" variant="ghost" onClick={() => openEdit(budget)}><Pencil size={14} />Edit limit</Button><Button size="icon" variant="ghost" className="delete-icon-button" aria-label={`Delete ${budget.category} budget`} onClick={() => setDeleting(budget)}><Trash2 size={15} /></Button></span></div>
              </article>
            );
          })}
        </div>
      ) : <EmptyState title="No budget limits for this month" description="Set an overall limit or create category budgets. Spendwise compares each plan with your recorded expenses." icon="budget" action={<Button onClick={openNew}><CirclePlus size={15} />Set a budget</Button>} />}
      <SavingsGoalsPanel />
      <p className="page-disclaimer">Budget status is computed from saved transaction records on this device. Income is never counted as spending. Offline edits are not presented as server-confirmed.</p>
      <BudgetEditor key={editing?.sync_id ?? "new"} open={editorOpen} onOpenChange={setEditorOpen} record={editing} onSaved={setNotice} />
      <ConfirmDialog open={Boolean(deleting)} onOpenChange={(open) => { if (!open) setDeleting(null); }} title="Delete this budget?" description={deleting ? `${deleting.category} · ${monthLabel(deleting.period)} · ${formatPaise(deleting.limit_paise)}. The budget remains visible in the server snapshot until the delete is accepted.` : "This budget will be marked deleted."} confirmLabel="Delete budget" onConfirm={remove} />
      <ConfirmDialog open={demoConfirm} onOpenChange={setDemoConfirm} title="Load synthetic sample budgets and expenses?" description="This resets existing synthetic rows and loads seven months of sample transactions plus current/previous-month budgets. Personal transactions and budgets remain unchanged, and matching personal budgets are skipped. Samples are included in summaries until cleared in Account & Data. Nothing is connected to a bank." confirmLabel="Load sample demo" onConfirm={tryDemo} />
    </div>
  );
}
