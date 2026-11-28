import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowDownRight, ArrowUpRight, Check, CirclePlus, FileUp, Search, Trash2 } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState, PageError } from "@/components/Surface";
import { api } from "@/lib/api";
import { useWorkspace } from "@/lib/workspace-context";
import { amountInputFromPaise, decimalAmountFromPaise, formatDate, formatPaise, parseMoneyInput, transactionPaise } from "@/lib/money";
import type { TransactionInput, TransactionRecord, TransactionType } from "@/lib/types";

const categories = ["Food", "Transport", "Shopping", "Education", "Housing", "Utilities", "Health", "Entertainment", "Other", "Salary"];

function TransactionEditor({ open, onOpenChange, record, onSaved }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  record: TransactionRecord | null;
  onSaved: (message: string) => void;
}) {
  const workspace = useWorkspace();
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [type, setType] = useState<TransactionType>("expense");
  const [category, setCategory] = useState("");
  const [merchant, setMerchant] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDescription(record?.description ?? "");
    setAmount(record ? amountInputFromPaise(transactionPaise(record)) : "");
    setDate(record?.transaction_date ?? new Date().toISOString().slice(0, 10));
    setType(record?.transaction_type ?? "expense");
    setCategory(record?.category ?? "");
    setMerchant(record?.merchant ?? "");
    setNotes(record?.notes ?? "");
    setError(null);
  }, [open, record?.sync_id]);
  const resetForm = () => {
    setDescription(record?.description ?? "");
    setAmount(record ? amountInputFromPaise(transactionPaise(record)) : "");
    setDate(record?.transaction_date ?? new Date().toISOString().slice(0, 10));
    setType(record?.transaction_type ?? "expense");
    setCategory(record?.category ?? "");
    setMerchant(record?.merchant ?? "");
    setNotes(record?.notes ?? "");
    setError(null);
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(null);
    const parsedAmount = parseMoneyInput(amount);
    if (!description.trim()) { setError("Enter a description."); return; }
    if (!parsedAmount) { setError("Enter an amount greater than zero with no more than two decimal places."); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(`${date}T00:00:00`).getTime())) { setError("Choose a valid transaction date."); return; }
    const input: TransactionInput = {
      description: description.trim(),
      amount: decimalAmountFromPaise(parsedAmount),
      transaction_date: date,
      transaction_type: type,
      category: category.trim(),
      merchant: merchant.trim(),
      notes: notes.trim(),
    };
    setSaving(true);
    try {
      if (record) await workspace.updateTransaction(record, input);
      else await workspace.addTransaction(input);
      onOpenChange(false);
      onSaved(record ? "Change saved on this device. Sync status is shown on the ledger." : "Transaction saved on this device. Sync status is shown on the ledger.");
      resetForm();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The transaction could not be saved locally.");
    } finally { setSaving(false); }
  };
  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value) resetForm(); onOpenChange(value); }}>
      <DialogContent className="dialog-content">
        <DialogHeader><DialogTitle>{record ? "Edit transaction" : "Add a transaction"}</DialogTitle><DialogDescription>{record ? "Update the details you want to keep." : "Add a private record. It is saved on this device first."}</DialogDescription></DialogHeader>
        <form className="form-grid" onSubmit={(event) => void submit(event)}>
          <div className="form-field-full"><Label htmlFor="transaction-description">Description</Label><Input id="transaction-description" required maxLength={140} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="e.g. Weekly groceries" /></div>
          <div><Label htmlFor="transaction-amount">Amount (₹)</Label><Input id="transaction-amount" type="text" inputMode="decimal" autoComplete="off" maxLength={13} value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" required /></div>
          <div><Label htmlFor="transaction-date">Date</Label><Input id="transaction-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></div>
          <div><Label htmlFor="transaction-type">Type</Label><select id="transaction-type" className="field-select" value={type} onChange={(event) => setType(event.target.value as TransactionType)}><option value="expense">Expense</option><option value="income">Income</option></select></div>
          <div><Label htmlFor="transaction-category">Category</Label><select id="transaction-category" className="field-select" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">Suggest from description</option>{categories.map((item) => <option key={item} value={item}>{item}</option>)}</select></div>
          <div><Label htmlFor="transaction-merchant">Merchant <span className="label-optional">Optional</span></Label><Input id="transaction-merchant" maxLength={100} value={merchant} onChange={(event) => setMerchant(event.target.value)} placeholder="Shop or payee" /></div>
          <div className="form-field-full"><Label htmlFor="transaction-notes">Notes <span className="label-optional">Optional</span></Label><textarea id="transaction-notes" className="field-textarea" maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Short context for future you" /></div>
          <p className="field-note form-field-full">Amounts are entered to two decimal places and stored as integer paise.</p>
          {error && <p className="inline-error form-field-full" role="alert">{error}</p>}
          <DialogFooter className="form-field-full dialog-actions"><Button type="button" variant="outline" onClick={() => { resetForm(); onOpenChange(false); }}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? "Saving…" : record ? "Save change" : "Add transaction"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TransactionRow({ record, onEdit, onDelete }: {
  record: TransactionRecord;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const workspace = useWorkspace();
  const operations = workspace.pendingOperations.filter((operation) => operation.sync_id === record.sync_id);
  const syncLabel = operations.some((operation) => operation.state === "conflict") ? "Conflict"
    : operations.some((operation) => operation.state === "failed") ? "Needs attention"
      : operations.length ? "On this device" : "Synced";
  return (
    <tr>
      <td><div className="ledger-description"><span className={`transaction-icon transaction-icon-${record.transaction_type}`}>{record.transaction_type === "income" ? <ArrowDownRight size={16} /> : <ArrowUpRight size={16} />}</span><span><strong>{record.description}</strong><small>{record.merchant || formatDate(record.transaction_date)}{record.is_demo && <Badge variant="outline" className="demo-badge">SAMPLE</Badge>}</small></span></div></td>
      <td><Badge variant="outline" className="category-badge">{record.category || "Uncategorised"}</Badge></td>
      <td>{formatDate(record.transaction_date)}</td>
      <td><span className={`ledger-amount ${record.transaction_type === "income" ? "amount-income" : ""}`}>{record.transaction_type === "income" ? "+" : "−"}{formatPaise(transactionPaise(record))}</span></td>
      <td><span className={`local-sync-mark ${operations.length ? "local-sync-pending" : ""}`}><i />{syncLabel}</span></td>
      <td><div className="ledger-actions"><Button variant="ghost" size="sm" onClick={onEdit}>Edit</Button><Button variant="ghost" size="icon" className="delete-icon-button" aria-label={`Delete ${record.description}`} onClick={onDelete}><Trash2 size={15} /></Button></div></td>
    </tr>
  );
}

export function TransactionsPage() {
  const workspace = useWorkspace();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [type, setType] = useState("all");
  const [monthScope, setMonthScope] = useState("month");
  const [editorOpen, setEditorOpen] = useState(() => searchParams.get("add") === "expense");
  const [editing, setEditing] = useState<TransactionRecord | null>(null);
  const [deleting, setDeleting] = useState<TransactionRecord | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importFeedback, setImportFeedback] = useState<{ imported: number; total_rows: number; errors: Array<{ row: number; error: string }>; fileName: string } | null>(null);
  const [importBusy, setImportBusy] = useState(false);

  const filtered = useMemo(() => workspace.transactions.filter((item) => {
    if (monthScope === "month" && !item.transaction_date.startsWith(workspace.period)) return false;
    if (category !== "all" && item.category !== category) return false;
    if (type !== "all" && item.transaction_type !== type) return false;
    const query = search.trim().toLocaleLowerCase();
    if (query && !`${item.description} ${item.merchant} ${item.category} ${item.notes}`.toLocaleLowerCase().includes(query)) return false;
    return true;
  }).sort((a, b) => b.transaction_date.localeCompare(a.transaction_date) || String(b.sync_id).localeCompare(String(a.sync_id))), [workspace.transactions, workspace.period, monthScope, category, type, search]);

  const openCreate = () => { setEditing(null); setEditorOpen(true); setNotice(null); };
  const openEdit = (record: TransactionRecord) => { setEditing(record); setEditorOpen(true); setNotice(null); };

  useEffect(() => {
    if (searchParams.get("add") !== "expense") return;
    setEditing(null);
    setEditorOpen(true);
  }, [searchParams]);

  const changeEditorOpen = (open: boolean) => {
    setEditorOpen(open);
    if (!open && searchParams.has("add")) {
      const remaining = new URLSearchParams(searchParams);
      remaining.delete("add");
      setSearchParams(remaining, { replace: true });
    }
  };

  const deleteSelected = async () => {
    if (!deleting) return;
    await workspace.deleteTransaction(deleting);
    setNotice("Deletion saved on this device. The record remains queued until the server accepts its tombstone.");
    setDeleting(null);
  };

  const importCsv = async (file: File | undefined) => {
    if (!file) return;
    setImportError(null); setImportFeedback(null);
    if (!workspace.online || workspace.offlineOnly) { setImportError("CSV import needs a connection. You can still add entries individually while offline."); return; }
    if (!file.name.toLowerCase().endsWith(".csv") && file.type !== "text/csv") { setImportError("Choose a CSV file."); return; }
    if (file.size > 1024 * 1024) { setImportError("This CSV is larger than the 1 MiB import limit."); return; }
    const form = new FormData(); form.append("file", file);
    setImportBusy(true);
    try {
      const result = await api<{ imported: number; total_rows: number; errors: Array<{ row: number; error: string }> }>("/api/transactions/import", { method: "POST", headers: { "X-Spendwise-Owner": workspace.ownerId }, body: form });
      setImportFeedback({ ...result, fileName: file.name });
      setNotice(`${result.imported} of ${result.total_rows} CSV rows were accepted by the server.`);
      try { await workspace.refreshSnapshot(); }
      catch { setImportError("The import was accepted, but the refreshed account snapshot is not available yet. Use Try sync again above."); }
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "CSV import failed.");
    } finally { setImportBusy(false); }
  };

  return (
    <div className="page-stack">
      <div className="page-action-row"><div className="page-statline">{filtered.length} {filtered.length === 1 ? "record" : "records"} · {monthScope === "month" ? "selected month" : "all saved dates"}</div><div className="toolbar-actions"><label className={`button-like secondary-button import-control${importBusy ? " disabled" : ""}`}><FileUp size={15} />{importBusy ? "Importing…" : "Import CSV"}<input type="file" accept=".csv,text/csv" disabled={importBusy || !workspace.online || workspace.offlineOnly} onChange={(event) => { void importCsv(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label><Button onClick={openCreate}><CirclePlus size={16} />Add transaction</Button></div></div>
      {notice && <div className="inline-success"><Check size={15} />{notice}</div>}
      {importError && <PageError title="CSV import needs attention" description={importError} />}
      {importFeedback && <div className="import-feedback"><strong>{importFeedback.fileName}</strong><span>{importFeedback.imported} of {importFeedback.total_rows} rows accepted.</span>{importFeedback.errors.length > 0 && <details><summary>{importFeedback.errors.length} row(s) need review</summary><ul>{importFeedback.errors.map((item) => <li key={`${item.row}-${item.error}`}>Row {item.row}: {item.error}</li>)}</ul></details>}</div>}
      {!workspace.online && <div className="offline-hint"><span /> You can keep adding and editing rows offline; CSV import needs a connection.</div>}

      <section className="ledger-panel">
        <div className="ledger-toolbar">
          <div className="ledger-search"><Search size={16} /><Input type="search" aria-label="Search transaction descriptions or merchants" placeholder="Search descriptions or merchants" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
          <Tabs value={monthScope} onValueChange={setMonthScope} className="scope-tabs"><TabsList><TabsTrigger value="month">This month</TabsTrigger><TabsTrigger value="all">All dates</TabsTrigger></TabsList></Tabs>
          <label className="filter-label"><span className="sr-only">Category filter</span><select className="field-select compact-select" value={category} onChange={(event) => setCategory(event.target.value)}><option value="all">All categories</option>{categories.map((item) => <option value={item} key={item}>{item}</option>)}</select></label>
          <label className="filter-label"><span className="sr-only">Transaction type filter</span><select className="field-select compact-select" value={type} onChange={(event) => setType(event.target.value)}><option value="all">All types</option><option value="expense">Expenses</option><option value="income">Income</option></select></label>
        </div>
        <div className="ledger-table-wrap">
          {filtered.length ? <table className="ledger-table"><thead><tr><th>TRANSACTION</th><th>CATEGORY</th><th>DATE</th><th>AMOUNT</th><th>SYNC</th><th>ACTIONS</th></tr></thead><tbody>{filtered.map((record) => <TransactionRow key={record.sync_id} record={record} onEdit={() => openEdit(record)} onDelete={() => setDeleting(record)} />)}</tbody></table> : <EmptyState title={search || category !== "all" || type !== "all" ? "No matching transactions" : "No transactions yet"} description={search || category !== "all" || type !== "all" ? "Try clearing a filter or using a different search term." : "Start a private ledger entry. Your records will be saved on this device first."} icon={search ? "search" : "records"} action={!search && <Button variant="outline" onClick={openCreate}>Add your first transaction</Button>} />}
        </div>
        <div className="ledger-footer"><span>Local edits are clearly marked until a server revision acknowledges them.</span><a href="/static/sample.csv" download="sample.csv">Download illustrative sample CSV</a></div>
      </section>
      <TransactionEditor key={editing?.sync_id ?? "create"} open={editorOpen} onOpenChange={changeEditorOpen} record={editing} onSaved={setNotice} />
      <ConfirmDialog open={Boolean(deleting)} onOpenChange={(open) => { if (!open) setDeleting(null); }} title="Delete this transaction?" description={deleting ? `“${deleting.description}” · ${formatPaise(transactionPaise(deleting))}. The delete is saved as a local tombstone and stays recoverable until the server accepts it.` : "This record will be marked deleted."} confirmLabel="Delete transaction" onConfirm={deleteSelected} />
    </div>
  );
}
