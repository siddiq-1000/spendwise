import { useState } from "react";
import { FlaskConical, LoaderCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useWorkspace } from "@/lib/workspace-context";
import { monthKey } from "@/lib/money";

export function SampleWorkspace() {
  const workspace = useWorkspace();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const sampleCount = workspace.transactions.filter((row) => row.is_demo).length;
  const disabled = !workspace.online || workspace.offlineOnly || workspace.pendingOperations.length > 0 || workspace.demoAction?.phase === "loading";
  const loadSamples = async () => {
    setConfirmOpen(false);
    try {
      await workspace.resetDemo(false);
      workspace.setPeriod(monthKey());
    } catch {
      // Shared workspace status persists if the user navigates while this request finishes.
    }
  };

  return <>
    <section className="demo-budget-strip sample-workspace-panel" aria-label="Sample income and expense workspace">
      <div>
        <span className="sample-badge">SAMPLE WORKSPACE</span>
        <strong>See what you earned, spent and have left in your records.</strong>
        <p>Load seven months of fictional ₹65,000 monthly salary, groceries, rent, travel, bills and budgets. The cards below calculate income, expenses and net flow—not a bank balance. The agent queries the same saved records.</p>
        {sampleCount > 0 && <p><strong>{sampleCount} sample transactions are included in this account’s totals.</strong> <Link to="/account">Clear synthetic rows in Account &amp; Data</Link> when finished.</p>}
        {disabled && <p>Connect and sync or resolve pending edits before loading samples.</p>}
        {workspace.demoAction && <p className={`demo-action-status demo-action-${workspace.demoAction.phase}`} role={workspace.demoAction.phase === "error" ? "alert" : "status"} aria-live={workspace.demoAction.phase === "error" ? "assertive" : "polite"}>
          {workspace.demoAction.phase === "loading" && <LoaderCircle size={14} aria-hidden="true" className="demo-action-spinner" />}
          {workspace.demoAction.message}
        </p>}
      </div>
      <div className="sample-workspace-actions">
        <Button variant="outline" disabled={disabled} onClick={() => setConfirmOpen(true)}>
          {workspace.demoAction?.phase === "loading" ? <LoaderCircle size={16} aria-hidden="true" className="demo-action-spinner" /> : <FlaskConical size={16} />}
          {workspace.demoAction?.phase === "loading" ? "Loading samples…" : sampleCount ? "Reload sample workspace" : "Load sample workspace"}
        </Button>
        {sampleCount > 0 && <Link className="text-link" to="/assistant">Ask about these records</Link>}
      </div>
    </section>
    <ConfirmDialog open={confirmOpen} onOpenChange={setConfirmOpen} title="Load sample income, expenses and budgets?" description="This replaces only existing synthetic demo rows with seven months of fictional transactions and sample budgets. Personal transactions and budgets remain unchanged; matching personal budgets are skipped. Samples will affect your totals and agent answers until cleared in Account & Data. No bank is connected." confirmLabel="Load sample workspace" onConfirm={loadSamples} />
  </>;
}
