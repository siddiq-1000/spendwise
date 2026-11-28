import type {
  BudgetInput,
  BudgetRecord,
  EntityKind,
  OperationData,
  OwnerPartition,
  SyncAction,
  SyncOperation,
  SyncResponse,
  SyncSnapshot,
  TransactionInput,
  TransactionRecord,
} from "@/lib/types";
import { parseMoneyInput, paiseFromAmount, decimalAmountFromPaise } from "@/lib/money";

const DB_NAME = "spendwise-owner-cache-v1";
const DB_VERSION = 1;
const STORE = "owners";
const REMEMBERED_OWNER_KEY = "spendwise:remembered-owner";

let database: Promise<IDBDatabase> | null = null;
let changeChannel: BroadcastChannel | null = null;
let subscriptions = 0;

export function subscribeOwnerChanges(ownerId: string, onChange: () => void): () => void {
  if (typeof BroadcastChannel === "undefined") return () => undefined;
  const channel = changeChannel ??= new BroadcastChannel("spendwise-owner-changes-v1");
  subscriptions += 1;
  const listener = (event: MessageEvent<{ ownerId?: string }>) => {
    if (event.data?.ownerId === ownerId) onChange();
  };
  channel.addEventListener("message", listener);
  return () => {
    channel.removeEventListener("message", listener);
    subscriptions -= 1;
    if (subscriptions === 0) { channel.close(); changeChannel = null; }
  };
}

function openDb(): Promise<IDBDatabase> {
  if (!("indexedDB" in window)) return Promise.reject(new Error("This browser does not support local offline storage."));
  if (!database) {
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "ownerId" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("Could not open local data storage."));
      request.onblocked = () => reject(new Error("Local data storage is blocked by another Spendwise tab."));
    });
  }
  return database;
}

function emptyPartition(ownerId: string): OwnerPartition {
  return { ownerId, snapshot: null, operations: [], updatedAt: new Date().toISOString() };
}

function updateOwner(ownerId: string, updater: (current: OwnerPartition) => OwnerPartition): Promise<OwnerPartition> {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, "readwrite");
    const objectStore = transaction.objectStore(STORE);
    const request = objectStore.get(ownerId);
    let result: OwnerPartition | null = null;
    request.onsuccess = () => {
      try {
        const current = (request.result as OwnerPartition | undefined) ?? emptyPartition(ownerId);
        result = { ...updater(current), updatedAt: new Date().toISOString() };
        objectStore.put(result);
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    };
    request.onerror = () => reject(request.error ?? new Error("Could not read local account data."));
    transaction.oncomplete = () => {
      if (!result) { reject(new Error("Local storage update did not complete.")); return; }
      try { changeChannel?.postMessage({ ownerId }); } catch { /* The persisted write still succeeded. */ }
      resolve(result);
    };
    transaction.onerror = () => reject(transaction.error ?? new Error("Could not save local account data."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Local account data could not be saved."));
  }));
}

export function randomId(): string {
  return crypto.randomUUID();
}

export function rememberOwner(ownerId: string): void {
  try { window.localStorage.setItem(REMEMBERED_OWNER_KEY, ownerId); } catch { /* local storage can be disabled */ }
}

export function rememberedOwner(): string | null {
  try { return window.localStorage.getItem(REMEMBERED_OWNER_KEY); } catch { return null; }
}

export async function readPartition(ownerId: string): Promise<OwnerPartition> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, "readonly");
    const request = transaction.objectStore(STORE).get(ownerId);
    request.onsuccess = () => resolve((request.result as OwnerPartition | undefined) ?? emptyPartition(ownerId));
    request.onerror = () => reject(request.error ?? new Error("Could not read this device’s saved account data."));
  });
}

export async function hasCachedOwner(ownerId: string): Promise<boolean> {
  try {
    const partition = await readPartition(ownerId);
    return Boolean(partition.snapshot || partition.operations.length);
  } catch {
    return false;
  }
}

export async function saveSnapshot(ownerId: string, snapshot: SyncSnapshot): Promise<OwnerPartition> {
  if (snapshot.owner_id !== ownerId) throw new Error("The server returned data for a different account. It was not saved to this device.");
  return updateOwner(ownerId, (current) => ({
    ...current,
    snapshot: current.snapshot && current.snapshot.version > snapshot.version ? current.snapshot : snapshot,
  }));
}

function latestRecord<T extends TransactionRecord | BudgetRecord>(
  snapshot: SyncSnapshot | null,
  entity: EntityKind,
  syncId: string,
): T | undefined {
  const records = entity === "transaction" ? snapshot?.transactions : snapshot?.budgets;
  return records?.find((record) => record.sync_id === syncId) as T | undefined;
}

export function queueOperation(
  ownerId: string,
  entity: EntityKind,
  syncId: string,
  action: SyncAction,
  data: OperationData,
): Promise<OwnerPartition> {
  return updateOwner(ownerId, (current) => {
    const existingRecord = latestRecord(current.snapshot, entity, syncId);
    const related = current.operations.filter((operation) => operation.entity === entity && operation.sync_id === syncId);
    if (related.some((operation) => operation.state === "conflict")) {
      throw new Error("Resolve this sync conflict before making another edit.");
    }
    const coalescible = [...related].reverse().find((operation) => operation.state === "failed" || (!operation.attempted && operation.state === "queued"));
    const operations = [...current.operations];
    if (coalescible) {
      if (action === "delete" && related.length === 1 && coalescible.action === "upsert" && coalescible.base_revision === 0 && !existingRecord) {
        return { ...current, operations: operations.filter((operation) => operation.op_id !== coalescible.op_id) };
      }
      const index = operations.findIndex((operation) => operation.op_id === coalescible.op_id);
      operations[index] = {
        ...coalescible,
        op_id: coalescible.state === "failed" ? randomId() : coalescible.op_id,
        attempted: false,
        action,
        data: action === "delete" ? coalescible.data : data,
        state: "queued",
        error: undefined,
      };
      return { ...current, operations };
    }
    const operation: SyncOperation = {
      op_id: randomId(),
      entity,
      sync_id: syncId,
      action,
      base_revision: existingRecord?.revision ?? 0,
      data,
      created_at: Date.now(),
      state: "queued",
    };
    return { ...current, operations: [...operations, operation] };
  });
}

export async function markInflight(ownerId: string, opIds: string[]): Promise<OwnerPartition> {
  const selected = new Set(opIds);
  return updateOwner(ownerId, (current) => ({
    ...current,
    operations: current.operations.map((operation) => selected.has(operation.op_id) && ["queued", "inflight"].includes(operation.state)
      ? { ...operation, state: "inflight", attempted: true, error: undefined }
      : operation),
  }));
}

export function selectSyncBatch(operations: SyncOperation[]): SyncOperation[] {
  const seen = new Set<string>();
  const batch: SyncOperation[] = [];
  for (const operation of operations) {
    const key = `${operation.entity}:${operation.sync_id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (operation.state === "queued") batch.push(operation);
    if (batch.length === 100) break;
  }
  return batch;
}

export function recoverInterruptedOperations(ownerId: string): Promise<OwnerPartition> {
  return updateOwner(ownerId, (current) => ({
    ...current,
    operations: current.operations.map((operation) => operation.state === "inflight"
      ? { ...operation, state: "queued", attempted: true }
      : operation),
  }));
}

function revisionFromSnapshot(snapshot: SyncSnapshot, entity: EntityKind, syncId: string): number | null {
  const record = latestRecord(snapshot, entity, syncId);
  return record?.revision ?? null;
}

export async function applySyncResponse(ownerId: string, response: SyncResponse): Promise<OwnerPartition> {
  if (response.snapshot.owner_id !== ownerId) throw new Error("The sync response belongs to a different account.");
  return updateOwner(ownerId, (current) => {
    const snapshot = current.snapshot && current.snapshot.version > response.snapshot.version
      ? current.snapshot
      : response.snapshot;
    let operations = [...current.operations];
    for (const result of response.results) {
      const accepted = operations.find((operation) => operation.op_id === result.op_id);
      if (!accepted) continue;
      if (result.status === "applied") {
        operations = operations.filter((operation) => operation.op_id !== result.op_id);
        const revision = result.record?.revision ?? revisionFromSnapshot(snapshot, accepted.entity, accepted.sync_id);
        if (revision !== null) {
          operations = operations.map((operation) => !operation.attempted && operation.entity === accepted.entity && operation.sync_id === accepted.sync_id
            ? { ...operation, base_revision: revision, state: operation.state === "inflight" ? "queued" : operation.state }
            : operation);
        }
      } else {
        const serverRecord = result.record;
        operations = operations.map((operation) => operation.entity === accepted.entity && operation.sync_id === accepted.sync_id
          ? { ...operation, state: "conflict", conflict_record: serverRecord ?? undefined, error: "The server record changed since this edit was made." }
          : operation);
      }
    }
    operations = operations.map((operation) => operation.state === "inflight" ? { ...operation, state: "queued" } : operation);
    return { ...current, snapshot, operations };
  });
}

export async function markBatchError(
  ownerId: string,
  opIds: string[],
  message: string,
  validationError: boolean,
): Promise<OwnerPartition> {
  const selected = new Set(opIds);
  return updateOwner(ownerId, (current) => ({
    ...current,
    operations: current.operations.map((operation) => selected.has(operation.op_id)
      ? { ...operation, state: validationError ? "failed" : "queued", error: message }
      : operation),
  }));
}

export async function retryFailed(ownerId: string, opId?: string): Promise<OwnerPartition> {
  return updateOwner(ownerId, (current) => ({
    ...current,
    operations: current.operations.map((operation) => operation.state === "failed" && (!opId || operation.op_id === opId)
      ? { ...operation, state: "queued", error: undefined }
      : operation),
  }));
}

export async function resolveConflictWithServer(ownerId: string, opId: string): Promise<OwnerPartition> {
  return updateOwner(ownerId, (current) => {
    const selected = current.operations.find((operation) => operation.op_id === opId);
    if (!selected) return current;
    const operations = current.operations
      .filter((operation) => operation.entity !== selected.entity || operation.sync_id !== selected.sync_id);
    return { ...current, operations };
  });
}

export async function resolveConflictAsNewTransaction(ownerId: string, opId: string): Promise<OwnerPartition> {
  return updateOwner(ownerId, (current) => {
    const selected = current.operations.find((operation) => operation.op_id === opId);
    if (!selected || selected.entity !== "transaction") return current;
    const latestLocal = current.operations
      .filter((operation) => operation.entity === selected.entity && operation.sync_id === selected.sync_id && operation.state === "conflict")
      .at(-1) ?? selected;
    if (latestLocal.action !== "upsert") return current;
    const syncId = randomId();
    const newOperation: SyncOperation = {
      ...latestLocal,
      op_id: randomId(),
      sync_id: syncId,
      base_revision: 0,
      attempted: false,
      state: "queued",
      error: undefined,
      conflict_record: undefined,
      created_at: Date.now(),
    };
    return {
      ...current,
      operations: [
        ...current.operations.filter((operation) => operation.entity !== selected.entity || operation.sync_id !== selected.sync_id),
        newOperation,
      ],
    };
  });
}

export async function replacePartitionAfterRestore(ownerId: string, snapshot: SyncSnapshot): Promise<OwnerPartition> {
  if (snapshot.owner_id !== ownerId) throw new Error("The restored account does not match this session.");
  // Another tab may have saved an edit while confirmation was in flight. Preserve it;
  // its old revision will conflict rather than silently overwriting the restored state.
  return updateOwner(ownerId, (current) => ({ ...current, snapshot: current.snapshot && current.snapshot.version > snapshot.version ? current.snapshot : snapshot }));
}

function emptySnapshot(ownerId: string): SyncSnapshot {
  return { owner_id: ownerId, version: 0, transactions: [], budgets: [], synced_at: "" };
}

function projectTransaction(
  base: TransactionRecord | undefined,
  operation: SyncOperation,
): TransactionRecord {
  const input = operation.data as TransactionInput;
  const amountPaise = parseMoneyInput(input.amount) ?? paiseFromAmount(input.amount);
  return {
    id: base?.id ?? null,
    sync_id: operation.sync_id,
    revision: base?.revision ?? operation.base_revision,
    is_deleted: operation.action === "delete",
    description: input.description,
    amount: amountPaise / 100,
    amount_paise: amountPaise,
    transaction_type: input.transaction_type,
    category: input.category,
    transaction_date: input.transaction_date,
    merchant: input.merchant,
    notes: input.notes,
    category_source: "user",
    is_demo: base?.is_demo ?? false,
  };
}

function projectBudget(base: BudgetRecord | undefined, operation: SyncOperation): BudgetRecord {
  const input = operation.data as BudgetInput;
  const limitPaise = parseMoneyInput(input.limit) ?? paiseFromAmount(input.limit);
  return {
    id: base?.id ?? null,
    sync_id: operation.sync_id,
    revision: base?.revision ?? operation.base_revision,
    is_deleted: operation.action === "delete",
    period: input.period,
    category: input.category,
    limit: limitPaise / 100,
    limit_paise: limitPaise,
    is_demo: base?.is_demo ?? false,
  };
}

export function projectPartition(partition: OwnerPartition): {
  snapshot: SyncSnapshot;
  transactions: TransactionRecord[];
  budgets: BudgetRecord[];
} {
  const snapshot = partition.snapshot ?? emptySnapshot(partition.ownerId);
  const transactionMap = new Map(snapshot.transactions.map((record) => [record.sync_id, record]));
  const budgetMap = new Map(snapshot.budgets.map((record) => [record.sync_id, record]));
  for (const operation of [...partition.operations].sort((a, b) => a.created_at - b.created_at)) {
    if (operation.entity === "transaction") {
      const base = transactionMap.get(operation.sync_id);
      if (operation.action === "delete" && !base && operation.base_revision === 0) continue;
      transactionMap.set(operation.sync_id, projectTransaction(base, operation));
    } else {
      const base = budgetMap.get(operation.sync_id);
      if (operation.action === "delete" && !base && operation.base_revision === 0) continue;
      budgetMap.set(operation.sync_id, projectBudget(base, operation));
    }
  }
  const transactions = [...transactionMap.values()];
  const budgets = [...budgetMap.values()];
  return {
    snapshot,
    transactions: transactions.filter((record) => !record.is_deleted),
    budgets: budgets.filter((record) => !record.is_deleted),
  };
}

export function operationInputFromTransaction(record: TransactionRecord): TransactionInput {
  return {
    description: record.description,
    amount: decimalAmountFromPaise(record.amount_paise),
    transaction_date: record.transaction_date,
    transaction_type: record.transaction_type,
    category: record.category,
    merchant: record.merchant,
    notes: record.notes,
  };
}

export function operationInputFromBudget(record: BudgetRecord): BudgetInput {
  return {
    period: record.period,
    category: record.category,
    limit: decimalAmountFromPaise(record.limit_paise),
  };
}
