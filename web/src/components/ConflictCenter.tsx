import { useState } from "react";
import { AlertTriangle, Check, RotateCcw, Split } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/lib/workspace-context";
import type { SyncOperation } from "@/lib/types";

function ConflictCard({ operation }: { operation: SyncOperation }) {
  const workspace = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const isConflict = operation.state === "conflict";
  const label = operation.entity === "transaction"
    ? (operation.data as { description?: string }).description || "Transaction"
    : `${(operation.data as { category?: string }).category || "Budget"} budget`;
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setMessage(null);
    try { await action(); } catch (error) { setMessage(error instanceof Error ? error.message : "The change could not be saved."); }
    finally { setBusy(false); }
  };
  return (
    <article className={`conflict-card ${isConflict ? "conflict-card-conflict" : "conflict-card-error"}`}>
      <span className="conflict-icon">{isConflict ? <Split size={16} /> : <AlertTriangle size={16} />}</span>
      <div className="conflict-copy">
        <strong>{isConflict ? `${label} changed on the server` : `${label} still needs attention`}</strong>
        <p>{isConflict ? "Your local change is kept on this device. It was not allowed to overwrite the newer server version." : operation.error || "The server rejected this change. It remains in your local queue."}</p>
        {isConflict && <p className="conflict-server-note">Server version: {operation.conflict_record ? "available for review" : "included in the latest snapshot"}</p>}
        {message && <p className="inline-error" role="alert">{message}</p>}
      </div>
      <div className="conflict-actions">
        {isConflict ? (
          <>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(() => workspace.useServerConflict(operation.op_id))}><Check size={14} /> Use server version</Button>
            {operation.entity === "transaction" && operation.action === "upsert" && <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(() => workspace.saveConflictAsNew(operation.op_id))}><Split size={14} /> Save mine as new</Button>}
          </>
        ) : (
          <Button size="sm" variant="outline" disabled={busy || !workspace.online} onClick={() => void run(() => workspace.retryOperation(operation.op_id))}><RotateCcw size={14} /> Retry</Button>
        )}
      </div>
    </article>
  );
}

export function ConflictCenter() {
  const { pendingOperations } = useWorkspace();
  const grouped = new Map<string, SyncOperation>();
  for (const operation of pendingOperations) {
    if (operation.state !== "conflict" && operation.state !== "failed") continue;
    const key = `${operation.entity}:${operation.sync_id}`;
    const previous = grouped.get(key);
    if (!previous || operation.created_at >= previous.created_at) grouped.set(key, operation);
  }
  const issues = [...grouped.values()];
  if (!issues.length) return null;
  return <section className="conflict-center" aria-label="Changes needing attention">{issues.map((operation) => <ConflictCard key={operation.op_id} operation={operation} />)}</section>;
}
