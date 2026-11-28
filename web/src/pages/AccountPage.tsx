import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, Check, Clock3, FileArchive, HardDrive, KeyRound, ShieldAlert, Smartphone, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { InstallPwaButton } from "@/components/InstallPwaButton";
import { PageError } from "@/components/Surface";
import { useAuthSession } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { readPartition } from "@/lib/local-db";
import { useWorkspace } from "@/lib/workspace-context";
import type { RecoveryItem, RestorePreview, SyncSnapshot } from "@/lib/types";

function downloadJson(data: unknown, name: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = name; link.click();
  URL.revokeObjectURL(url);
}

export function AccountPage() {
  const auth = useAuthSession();
  const workspace = useWorkspace();
  const ownerHeaders = { "X-Spendwise-Owner": workspace.ownerId };
  const [exportConfirm, setExportConfirm] = useState(false);
  const [restorePreview, setRestorePreview] = useState<RestorePreview | null>(null);
  const [restoreSource, setRestoreSource] = useState("");
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [recovery, setRecovery] = useState<RecoveryItem[]>([]);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [demoAction, setDemoAction] = useState<"reset" | "clear" | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pending = workspace.pendingOperations.length > 0;
  const demoCount = workspace.transactions.filter((item) => item.is_demo).length + workspace.budgets.filter((item) => item.is_demo).length;

  const loadRecovery = async () => {
    if (!workspace.online || workspace.offlineOnly) return;
    setRecoveryError(null);
    try {
      const result = await api<{ items: RecoveryItem[] }>("/api/data/recovery", { headers: ownerHeaders });
      setRecovery(result.items ?? []);
    } catch (error) { setRecoveryError(error instanceof Error ? error.message : "Recovery list could not be loaded."); }
  };
  useEffect(() => { void loadRecovery(); }, [workspace.online, workspace.offlineOnly]);

  const exportBackup = async () => {
    if (!workspace.online || workspace.offlineOnly) throw new Error("Export needs a connection to the account backup endpoint.");
    if ((await readPartition(workspace.ownerId)).operations.length) throw new Error("Sync or resolve all pending edits before exporting the server backup.");
    const backup = await api<unknown>("/api/data/export", { headers: ownerHeaders });
    const date = new Date().toISOString().slice(0, 10);
    downloadJson(backup, `spendwise-backup-${date}.json`);
    setNotice("Backup downloaded. Keep this plaintext file somewhere private and secure.");
  };

  const stageBackup = async (backup: unknown, source: string) => {
    setRestoreError(null); setRestorePreview(null); setConfirmReplace(false); setRestoreBusy(true);
    try {
      const result = await api<RestorePreview>("/api/data/restore/preview", { method: "POST", headers: ownerHeaders, body: { backup } });
      setRestoreSource(source); setRestorePreview(result);
    } catch (error) { setRestoreError(error instanceof Error ? error.message : "The restore preview could not be prepared."); }
    finally { setRestoreBusy(false); }
  };

  const onBackupFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!workspace.online || workspace.offlineOnly) { setRestoreError("Restore requires a server connection."); return; }
    if (file.size > 12 * 1024 * 1024) { setRestoreError("This backup is larger than the 12 MiB file limit."); return; }
    try {
      const backup = JSON.parse(await file.text()) as unknown;
      await stageBackup(backup, file.name);
    } catch (error) {
      setRestoreError(error instanceof SyntaxError ? "That file is not valid JSON." : error instanceof Error ? error.message : "The backup file could not be read.");
    }
  };

  const restoreRecovery = async (item: RecoveryItem) => {
    if (pending) { setRestoreError("Resolve or sync pending local edits before restoring a backup."); return; }
    if (!workspace.online || workspace.offlineOnly) return;
    setRecoveryBusy(true); setRestoreError(null);
    try {
      const backup = await api<unknown>(`/api/data/recovery/${encodeURIComponent(item.id)}`, { headers: ownerHeaders });
      await stageBackup(backup, `Recovery copy · ${new Date(item.created_at).toLocaleString()}`);
    } catch (error) { setRestoreError(error instanceof Error ? error.message : "This recovery copy could not be previewed."); }
    finally { setRecoveryBusy(false); }
  };

  const confirmRestore = async () => {
    if (!restorePreview || !confirmReplace || pending) return;
    setRestoreBusy(true); setRestoreError(null);
    try {
      if ((await readPartition(workspace.ownerId)).operations.length) throw new Error("Another tab has pending local edits. Sync or resolve them before replacing account data.");
      const result = await api<{ snapshot: SyncSnapshot; recovery_id: string }>("/api/data/restore/confirm", {
        method: "POST",
        headers: ownerHeaders,
        body: { token: restorePreview.token, confirm: true },
      });
      await workspace.restoreSnapshot(result.snapshot);
      setRestorePreview(null); setConfirmReplace(false);
      const retained = (await readPartition(workspace.ownerId)).operations.length;
      setNotice(retained ? "Replace completed. Edits saved during replacement were retained; review their pending/conflict status. The pre-restore state is in Recovery." : "Replace completed. The pre-restore state is available in Recovery.");
      await loadRecovery();
    } catch (error) { setRestoreError(error instanceof Error ? error.message : "The replacement could not be completed."); }
    finally { setRestoreBusy(false); }
  };

  const runDemoAction = async () => {
    if (!demoAction) return;
    const selectedAction = demoAction;
    setDemoAction(null);
    try {
      const count = await workspace.resetDemo(selectedAction === "clear");
      setNotice(selectedAction === "clear" ? `${count} synthetic demo rows were removed. Your ordinary records were not changed.` : `${count} synthetic demo rows are available again. Your ordinary records were preserved.`);
    } catch {
      // The workspace-level status persists while the user navigates.
    }
  };

  return (
    <div className="page-stack account-page">
      {notice && <div className="inline-success"><Check size={15} />{notice}</div>}
      <section className="account-summary-card"><span className="account-summary-mark"><KeyRound size={20} /></span><div><p className="eyebrow">ACCOUNT OWNER</p><h2>{auth.user?.name || auth.offlineUser?.name || "Offline account"}</h2><p>{workspace.offlineOnly ? "Explicit offline session on this device" : "Identity verified by the account server"}</p></div><span className="owner-chip">ID scoped</span></section>

      {workspace.offlineOnly && <div className="security-warning"><ShieldAlert size={18} /><div><strong>Offline access is not encrypted on this device.</strong><p>Anyone who can use this browser profile may be able to open the cached records. Sign in online to return to server-authoritative access.</p></div></div>}

      <div className="account-grid">
        <Card className="surface-card" id="device-sync"><CardHeader><CardTitle><span><HardDrive size={16} />Device and sync</span></CardTitle></CardHeader><CardContent className="account-card-body">
          <div className="setting-row"><span>Connection</span><strong className={workspace.online && !workspace.offlineOnly ? "setting-green" : "setting-orange"}>{workspace.offlineOnly ? "Offline unlocked" : workspace.online ? "Online" : "Offline"}</strong></div>
          <div className="setting-row"><span>Changes waiting</span><strong>{workspace.pendingOperations.length}</strong></div>
          <div className="setting-row"><span>Last confirmed sync</span><strong>{workspace.lastSyncedAt ? new Date(workspace.lastSyncedAt).toLocaleString() : "No server sync yet"}</strong></div>
          <div className="storage-note">{auth.durableStorage ? "Durable account storage is enabled." : "Cross-device durable storage is not enabled in this environment yet."}</div>
          <p className="field-note"><strong>Phone + computer:</strong> open the same Spendwise PWA address and sign in with the same verified account on both devices. Reconnect and use Sync now on the sending and receiving device. Offline edits stay on their originating device until accepted by the server.</p>
          {!auth.durableStorage && <p className="field-note">This PWA currently uses staged SQLite server storage. A server restart/redeploy can lose that copy; managed durable storage still needs separate approval and configuration. “Up to date” confirms a sync response, not a durable backup.</p>}
          <p className="field-note"><strong>Separate native app:</strong> the Expo/React Native Mobile app has its own database. Installing this PWA does not install that native app, and records do not automatically cross between them.</p>
          <p className="field-note">Offline records are saved in IndexedDB per account. Browser data is not encrypted by this app.</p>
          <div className="account-card-actions"><Button variant="outline" disabled={!workspace.online || workspace.offlineOnly} onClick={() => void workspace.syncNow()}>Sync now</Button><InstallPwaButton /></div>
          <div className="install-steps"><span className="install-step-icon"><Smartphone size={18} /></span><p><strong>Install from your browser:</strong> Android Chrome → menu → Install app / Add to Home screen. iPhone Safari → Share → Add to Home Screen. Desktop Chrome/Edge → address-bar install icon. Use the full HTTPS app page, not an embedded preview. Installed mode uses the circular navigation button.</p></div>
        </CardContent></Card>

        <Card className="surface-card"><CardHeader><CardTitle><span><FileArchive size={16} />Backup and restore</span></CardTitle></CardHeader><CardContent className="account-card-body">
          <div className="privacy-callout"><AlertTriangle size={16} /><p><strong>Backup files contain plaintext financial records.</strong> Download or restore only on a device you trust. This app does not claim to encrypt them.</p></div>
          <div className="account-action-block"><div><strong>Export my account</strong><p>{pending ? "Sync or resolve pending edits first so the server backup includes your saved changes." : "Download the authenticated server backup before changing data."}</p></div><Button variant="outline" disabled={!workspace.online || workspace.offlineOnly || pending} onClick={() => setExportConfirm(true)}><ArrowDownToLine size={15} />Export JSON</Button></div>
          <div className="account-action-block"><div><strong>Preview a backup</strong><p>Upload a JSON backup. Nothing changes until you explicitly confirm a replacement.</p></div><Button variant="outline" disabled={!workspace.online || workspace.offlineOnly || pending || restoreBusy} onClick={() => fileRef.current?.click()}><Upload size={15} />Choose file</Button><input ref={fileRef} className="sr-only" type="file" accept=".json,application/json" onChange={(event) => void onBackupFile(event)} /></div>
          {pending && <p className="inline-warning"><AlertTriangle size={14} />Restore is disabled while {workspace.pendingOperations.length} local edit(s) remain pending.</p>}
          {restoreBusy && <p className="field-note">Preparing a non-mutating restore preview…</p>}
          {restoreError && <PageError title="Restore needs attention" description={restoreError} />}
          <div className="recovery-section"><div className="recovery-title"><span><Clock3 size={14} />Pre-restore recovery copies</span><Button variant="ghost" size="sm" onClick={() => void loadRecovery()} disabled={!workspace.online || workspace.offlineOnly}>Refresh</Button></div>
            {recoveryError && <p className="inline-error">{recoveryError}</p>}
            {!recovery.length && !recoveryError ? <p className="field-note">No recovery copy is currently available.</p> : recovery.map((item) => <div className="recovery-row" key={item.id}><span><strong>{new Date(item.created_at).toLocaleString()}</strong><small>{item.transaction_count} transactions · {item.budget_count} budgets</small></span><Button size="sm" variant="outline" disabled={!workspace.online || workspace.offlineOnly || pending || recoveryBusy} onClick={() => void restoreRecovery(item)}><ArrowUpFromLine size={13} />Preview recovery</Button></div>)}
          </div>
        </CardContent></Card>
      </div>

      <Card className="surface-card"><CardHeader><CardTitle><span><Smartphone size={16} />Synthetic demo data</span></CardTitle></CardHeader><CardContent className="account-card-body">
        <div className="demo-data-callout"><span className="demo-data-count">{demoCount}</span><p><strong>Illustrative server rows</strong><br />These are explicitly labelled synthetic records. Reset and clear actions do not alter your ordinary transactions or budgets.</p></div>
        <div className="account-card-actions"><Button variant="outline" disabled={!workspace.online || workspace.offlineOnly || pending || workspace.demoAction?.phase === "loading"} onClick={() => setDemoAction("reset")}>{demoCount === 0 ? "Add synthetic examples" : "Reset synthetic examples"}</Button><Button variant="outline" className="delete-outline" disabled={!workspace.online || workspace.offlineOnly || pending || demoCount === 0 || workspace.demoAction?.phase === "loading"} onClick={() => setDemoAction("clear")}><Trash2 size={14} />Clear synthetic rows</Button></div>
        {workspace.demoAction && <p className={`demo-action-status demo-action-${workspace.demoAction.phase}`} role={workspace.demoAction.phase === "error" ? "alert" : "status"}>{workspace.demoAction.message}</p>}
        <p className="field-note">Demo actions are separate from backup restore. They require a connection and explicit confirmation.</p>
      </CardContent></Card>

      <div className="account-signout-row"><div><strong>Finished on this device?</strong><p>Signing out clears rendered values and stops the private sync view. This device’s account-partitioned cache remains available only through explicit offline unlock.</p></div><Button variant="outline" onClick={() => void auth.signOut()}>Sign out</Button></div>

      <ConfirmDialog open={exportConfirm} onOpenChange={setExportConfirm} title="Download a plaintext backup?" description="The JSON file contains your account’s financial records. It is not encrypted. Store it somewhere private and secure." confirmLabel="Download backup" onConfirm={exportBackup} />

      <Dialog open={Boolean(restorePreview)} onOpenChange={(open) => { if (!open) { setRestorePreview(null); setConfirmReplace(false); } }}>
        <DialogContent className="dialog-content restore-preview-dialog">
          <DialogHeader><DialogTitle>Review replacement before continuing</DialogTitle><DialogDescription>Preview only. The server has not changed any records yet.</DialogDescription></DialogHeader>
          {restorePreview && <div className="restore-preview-details"><div><small>SOURCE</small><strong>{restoreSource}</strong></div><div><small>BACKUP TRANSACTIONS</small><strong>{restorePreview.transaction_count}</strong></div><div><small>BACKUP BUDGETS</small><strong>{restorePreview.budget_count}</strong></div><div><small>CURRENT SERVER VERSION</small><strong>{restorePreview.current_version}</strong></div><div><small>PREVIEW EXPIRES</small><strong>{new Date(restorePreview.expires_at).toLocaleString()}</strong></div><p><AlertTriangle size={15} />Confirming replaces the current online records. A recovery copy will be kept by the server first.</p></div>}
          <label className="replace-check"><input type="checkbox" checked={confirmReplace} onChange={(event) => setConfirmReplace(event.target.checked)} /><span>I understand this will REPLACE my current account records with this backup.</span></label>
          {pending && <p className="inline-error">Pending local changes must be resolved before replacement.</p>}
          <DialogFooter className="dialog-actions"><Button variant="outline" onClick={() => { setRestorePreview(null); setConfirmReplace(false); }}>Cancel</Button><Button variant="destructive" disabled={!confirmReplace || pending || restoreBusy || !workspace.online || workspace.offlineOnly} onClick={() => void confirmRestore()}>{restoreBusy ? "Replacing…" : "REPLACE MY DATA"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog open={demoAction !== null} onOpenChange={(open) => { if (!open) setDemoAction(null); }} title={demoAction === "reset" ? "Reset synthetic demo rows?" : "Clear synthetic demo rows?"} description={demoAction === "reset" ? "Only explicitly labelled synthetic transaction and budget rows are reset. Your ordinary records are preserved." : "Only explicitly labelled synthetic rows are removed. This action does not clear ordinary records and cannot be undone."} confirmLabel={demoAction === "reset" ? "Reset demo rows" : "Clear demo rows"} onConfirm={runDemoAction} />
    </div>
  );
}
