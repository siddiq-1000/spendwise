import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ApiError, api, getSyncSnapshot, postSync } from "@/lib/api";
import { useAuthSession } from "@/lib/auth-context";
import {
  applySyncResponse,
  markBatchError,
  markInflight,
  operationInputFromBudget,
  operationInputFromTransaction,
  projectPartition,
  queueOperation,
  randomId,
  readPartition,
  rememberOwner,
  replacePartitionAfterRestore,
  resolveConflictAsNewTransaction,
  resolveConflictWithServer,
  retryFailed,
  saveSnapshot,
  recoverInterruptedOperations,
  selectSyncBatch,
  subscribeOwnerChanges,
} from "@/lib/local-db";
import { monthKey } from "@/lib/money";
import type {
  AnomalyResponse,
  AssistantResponse,
  BudgetInput,
  BudgetRecord,
  ForecastResponse,
  OwnerPartition,
  SyncSnapshot,
  TransactionInput,
  TransactionRecord,
} from "@/lib/types";

export type SyncStatus = "loading" | "cached" | "synced" | "syncing" | "offline" | "error";
export interface DemoActionStatus {
  phase: "loading" | "success" | "error";
  message: string;
}

interface WorkspaceContextValue {
  ownerId: string;
  offlineOnly: boolean;
  online: boolean;
  ready: boolean;
  partition: OwnerPartition | null;
  snapshot: SyncSnapshot | null;
  transactions: TransactionRecord[];
  budgets: BudgetRecord[];
  pendingOperations: OwnerPartition["operations"];
  period: string;
  setPeriod: (period: string) => void;
  syncStatus: SyncStatus;
  syncError: string | null;
  demoAction: DemoActionStatus | null;
  lastSyncedAt: string | null;
  refreshSnapshot: () => Promise<void>;
  syncNow: () => Promise<void>;
  addTransaction: (input: TransactionInput) => Promise<string>;
  updateTransaction: (record: TransactionRecord, input: TransactionInput) => Promise<void>;
  deleteTransaction: (record: TransactionRecord) => Promise<void>;
  addBudget: (input: BudgetInput) => Promise<string>;
  updateBudgetLimit: (record: BudgetRecord, limit: string) => Promise<void>;
  deleteBudget: (record: BudgetRecord) => Promise<void>;
  retryOperation: (opId?: string) => Promise<void>;
  useServerConflict: (opId: string) => Promise<void>;
  saveConflictAsNew: (opId: string) => Promise<void>;
  restoreSnapshot: (snapshot: SyncSnapshot) => Promise<void>;
  refreshAnalysis: (period: string) => Promise<{ anomalies: AnomalyResponse; forecast: ForecastResponse }>;
  askAssistant: (query: string, period: string) => Promise<AssistantResponse>;
  resetDemo: (clearOnly: boolean) => Promise<number>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const auth = useAuthSession();
  const activeUser = auth.user ?? auth.offlineUser;
  if (!activeUser) throw new Error("WorkspaceProvider requires an authenticated or explicitly unlocked offline account.");
  return (
    <WorkspaceProviderForOwner
      key={`${activeUser.id}:${auth.offlineUser ? "offline" : "online"}`}
      ownerId={activeUser.id}
      offlineOnly={Boolean(auth.offlineUser && !auth.user)}
      onInvalidSession={auth.invalidateSession}
    >
      {children}
    </WorkspaceProviderForOwner>
  );
}

function WorkspaceProviderForOwner({
  children,
  ownerId,
  offlineOnly,
  onInvalidSession,
}: {
  children: ReactNode;
  ownerId: string;
  offlineOnly: boolean;
  onInvalidSession: () => void;
}) {
  const [partition, setPartition] = useState<OwnerPartition | null>(null);
  const [ready, setReady] = useState(false);
  const [online, setOnline] = useState(typeof navigator === "undefined" ? false : navigator.onLine);
  const [period, setPeriod] = useState(monthKey());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("loading");
  const [syncError, setSyncError] = useState<string | null>(null);
  const [demoAction, setDemoAction] = useState<DemoActionStatus | null>(null);
  const syncPromise = useRef<Promise<void> | null>(null);
  const demoActionPromise = useRef<Promise<number> | null>(null);
  const syncRerunRequested = useRef(false);
  const syncRunner = useRef<() => Promise<void>>(async () => undefined);
  const alive = useRef(true);
  const activeOwner = useRef(ownerId);
  const activeMode = useRef(offlineOnly);
  activeOwner.current = ownerId;
  activeMode.current = offlineOnly;

  const publishPartition = useCallback((value: OwnerPartition) => {
    if (alive.current && activeOwner.current === ownerId) setPartition(value);
  }, [ownerId]);

  const refreshSnapshot = useCallback(async () => {
    if (offlineOnly || !navigator.onLine) {
      setSyncStatus("offline");
      return;
    }
    try {
      const snapshot = await getSyncSnapshot(ownerId);
      if (!alive.current || activeOwner.current !== ownerId) return;
      if (snapshot.owner_id !== ownerId) throw new Error("This response belongs to a different account. Sync was stopped to protect your data.");
      const saved = await saveSnapshot(ownerId, snapshot);
      publishPartition(saved);
      setSyncError(null);
      setSyncStatus(saved.operations.length ? "cached" : "synced");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onInvalidSession();
        return;
      }
      setSyncError(error instanceof Error ? error.message : "Could not refresh this account’s records.");
      setSyncStatus(navigator.onLine ? "error" : "offline");
      throw error;
    }
  }, [offlineOnly, ownerId, onInvalidSession, publishPartition]);

  const syncNow = useCallback(async () => {
    if (offlineOnly || !navigator.onLine || !alive.current || activeOwner.current !== ownerId) {
      setSyncStatus("offline");
      return;
    }
    if (syncPromise.current) {
      syncRerunRequested.current = true;
      return syncPromise.current;
    }
    const runSync = async () => {
      let pendingBatchIds: string[] = [];
      setSyncStatus("syncing");
      setSyncError(null);
      try {
        for (;;) {
          if (!alive.current || activeOwner.current !== ownerId || activeMode.current || !navigator.onLine) break;
          const latest = await readPartition(ownerId);
          publishPartition(latest);
          const batch = selectSyncBatch(latest.operations);
          if (!batch.length) {
            if (syncRerunRequested.current) {
              syncRerunRequested.current = false;
              continue;
            }
            const hasBlocking = latest.operations.some((operation) => operation.state === "conflict" || operation.state === "failed");
            setSyncStatus(hasBlocking ? "error" : latest.operations.length ? "cached" : "synced");
            return;
          }
          const batchIds = new Set(batch.map((operation) => operation.op_id));
          const marked = await markInflight(ownerId, [...batchIds]);
          if (!alive.current || activeOwner.current !== ownerId) return;
          const outgoing = marked.operations.filter((operation) => batchIds.has(operation.op_id) && operation.state === "inflight");
          if (!outgoing.length) continue;
          pendingBatchIds = outgoing.map((operation) => operation.op_id);
          const response = await postSync(outgoing, ownerId);
          if (!alive.current || activeOwner.current !== ownerId) return;
          if (response.snapshot.owner_id !== ownerId) {
            onInvalidSession();
            return;
          }
          const updated = await applySyncResponse(ownerId, response);
          pendingBatchIds = [];
          publishPartition(updated);
          const conflict = updated.operations.find((operation) => operation.state === "conflict");
          if (conflict) {
            setSyncError("Some changes need your review before they can sync.");
            setSyncStatus("error");
            return;
          }
        }
        if (!navigator.onLine) setSyncStatus("offline");
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          onInvalidSession();
          return;
        }
        const isValidation = error instanceof ApiError && error.status === 422;
        const message = error instanceof Error ? error.message : "Sync could not finish.";
        try {
          if (pendingBatchIds.length) publishPartition(await markBatchError(ownerId, pendingBatchIds, message, isValidation));
        } catch {
          // The original storage or sync failure remains the visible error.
        }
        setSyncError(isValidation
          ? `${message} The rejected change is still on this device; edit it or retry after correcting it.`
          : message);
        setSyncStatus(navigator.onLine ? "error" : "offline");
      }
    };
    // Locks coordinate active tabs. Without them, immutable requests and server
    // receipts make concurrent identical retries safe rather than duplicating rows.
    const task = navigator.locks
      ? navigator.locks.request(`spendwise-sync:${ownerId}`, runSync)
      : runSync();
    syncPromise.current = task;
    try { await task; } finally {
      if (syncPromise.current === task) syncPromise.current = null;
      if (syncRerunRequested.current && alive.current && activeOwner.current === ownerId && !activeMode.current && navigator.onLine) {
        syncRerunRequested.current = false;
        void syncRunner.current();
      }
    }
  }, [offlineOnly, ownerId, onInvalidSession, publishPartition]);
  syncRunner.current = syncNow;

  const syncAndRefresh = useCallback(async () => {
    try {
      await refreshSnapshot();
      await syncNow();
    } catch {
      // refreshSnapshot already exposes the error and retains this device's cache.
    }
  }, [refreshSnapshot, syncNow]);

  useEffect(() => {
    alive.current = true;
    let current = true;
    setReady(false);
    setSyncStatus("loading");
    setSyncError(null);
    void (async () => {
      try {
        const cached = await recoverInterruptedOperations(ownerId);
        if (!current) return;
        setPartition(cached);
        setReady(true);
        setSyncStatus(offlineOnly || !navigator.onLine ? "offline" : cached.snapshot ? "cached" : "syncing");
        if (!offlineOnly && navigator.onLine) {
          try {
            await refreshSnapshot();
            await syncNow();
          } catch {
            // Cached account data remains available with its stale/error state.
          }
        }
      } catch (error) {
        if (!current) return;
        setSyncError(error instanceof Error ? error.message : "Local account storage could not be opened.");
        setSyncStatus("error");
        setReady(true);
      }
    })();
    return () => {
      current = false;
      alive.current = false;
    };
  }, [ownerId, offlineOnly, refreshSnapshot, syncNow]);

  useEffect(() => subscribeOwnerChanges(ownerId, () => {
    void readPartition(ownerId).then((latest) => {
      publishPartition(latest);
      if (!offlineOnly && navigator.onLine && alive.current) void syncNow();
    }).catch(() => undefined);
  }), [ownerId, offlineOnly, publishPartition, syncNow]);

  useEffect(() => {
    const stopPrivateSync = () => {
      alive.current = false;
      activeOwner.current = "";
      syncRerunRequested.current = false;
    };
    const onOnline = () => {
      setOnline(true);
      if (!offlineOnly) void refreshSnapshot().then(() => syncNow()).catch(() => undefined);
    };
    const onOffline = () => {
      setOnline(false);
      setSyncStatus("offline");
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void readPartition(ownerId).then(publishPartition).catch(() => undefined);
        if (navigator.onLine && !offlineOnly) void refreshSnapshot().then(() => syncNow()).catch(() => undefined);
      }
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("spendwise:session-ending", stopPrivateSync);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("spendwise:session-ending", stopPrivateSync);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [ownerId, offlineOnly, publishPartition, refreshSnapshot, syncNow]);

  const runMutation = useCallback(async (
    entity: "transaction" | "budget",
    syncId: string,
    action: "upsert" | "delete",
    data: TransactionInput | BudgetInput,
  ) => {
    const updated = await queueOperation(ownerId, entity, syncId, action, data);
    publishPartition(updated);
    if (navigator.onLine && !offlineOnly) void syncNow();
  }, [ownerId, offlineOnly, publishPartition, syncNow]);

  const addTransaction = useCallback(async (input: TransactionInput) => {
    const syncId = randomId();
    await runMutation("transaction", syncId, "upsert", input);
    return syncId;
  }, [runMutation]);

  const updateTransaction = useCallback(async (record: TransactionRecord, input: TransactionInput) => {
    await runMutation("transaction", record.sync_id, "upsert", input);
  }, [runMutation]);

  const deleteTransaction = useCallback(async (record: TransactionRecord) => {
    await runMutation("transaction", record.sync_id, "delete", operationInputFromTransaction(record));
  }, [runMutation]);

  const addBudget = useCallback(async (input: BudgetInput) => {
    const syncId = randomId();
    await runMutation("budget", syncId, "upsert", input);
    return syncId;
  }, [runMutation]);

  const updateBudgetLimit = useCallback(async (record: BudgetRecord, limit: string) => {
    await runMutation("budget", record.sync_id, "upsert", { ...operationInputFromBudget(record), limit });
  }, [runMutation]);

  const deleteBudget = useCallback(async (record: BudgetRecord) => {
    await runMutation("budget", record.sync_id, "delete", operationInputFromBudget(record));
  }, [runMutation]);

  const retryOperation = useCallback(async (opId?: string) => {
    publishPartition(await retryFailed(ownerId, opId));
    await syncNow();
  }, [ownerId, publishPartition, syncNow]);

  const useServerConflict = useCallback(async (opId: string) => {
    publishPartition(await resolveConflictWithServer(ownerId, opId));
    if (navigator.onLine && !offlineOnly) await syncNow();
  }, [ownerId, offlineOnly, publishPartition, syncNow]);

  const saveConflictAsNew = useCallback(async (opId: string) => {
    publishPartition(await resolveConflictAsNewTransaction(ownerId, opId));
    if (navigator.onLine && !offlineOnly) void syncNow();
  }, [ownerId, offlineOnly, publishPartition, syncNow]);

  const restoreSnapshot = useCallback(async (snapshot: SyncSnapshot) => {
    const saved = await replacePartitionAfterRestore(ownerId, snapshot);
    publishPartition(saved);
    setSyncError(null);
    setSyncStatus(saved.operations.length ? "cached" : "synced");
  }, [ownerId, publishPartition]);

  const refreshAnalysis = useCallback(async (selectedPeriod: string) => {
    const encoded = encodeURIComponent(selectedPeriod);
    const [anomalies, forecast] = await Promise.all([
      api<AnomalyResponse>(`/api/analysis/anomalies?period=${encoded}`, { headers: { "X-Spendwise-Owner": ownerId } }),
      api<ForecastResponse>(`/api/analysis/forecast?period=${encoded}`, { headers: { "X-Spendwise-Owner": ownerId } }),
    ]);
    return { anomalies, forecast };
  }, [ownerId]);

  const askAssistant = useCallback(async (query: string, selectedPeriod: string) => {
    return api<AssistantResponse>("/api/agent/query", {
      method: "POST",
      headers: { "X-Spendwise-Owner": ownerId },
      body: { query, period: selectedPeriod },
    });
  }, [ownerId]);

  const resetDemo = useCallback((clearOnly: boolean) => {
    if (demoActionPromise.current) {
      throw new Error("A synthetic-data request is already in progress. Your workspace is still available; wait for its status before trying again.");
    }
    const task = Promise.resolve().then(async () => {
      setDemoAction({ phase: "loading", message: clearOnly
        ? "Clearing synthetic records. You can continue using Spendwise while this finishes."
        : "Loading sample transactions and budgets. This may take a few seconds; you can continue using Spendwise while it finishes." });
      try {
        if (offlineOnly || !navigator.onLine) throw new Error("Synthetic demo actions require a connection.");
        if ((await readPartition(ownerId)).operations.length) throw new Error("Sync or resolve pending edits before changing synthetic demo rows.");
        let count: number;
        if (clearOnly) {
          const result = await api<{ deleted: number }>("/api/demo", { method: "DELETE", headers: { "X-Spendwise-Owner": ownerId }, body: { confirm: true } });
          count = result.deleted;
        } else {
          const result = await api<{ demo_count: number }>("/api/demo/reset", { method: "POST", headers: { "X-Spendwise-Owner": ownerId }, body: { confirm: true } });
          count = result.demo_count;
        }
        await refreshSnapshot();
        setDemoAction({ phase: "success", message: clearOnly
          ? `${count} synthetic rows cleared. Your ordinary records remain unchanged.`
          : `${count} sample transaction rows loaded. Overview and Ask Spendwise now use these saved records. Personal records stay unchanged; totals include both until you clear samples.` });
        return count;
      } catch (error) {
        setDemoAction({ phase: "error", message: error instanceof Error ? error.message : "The synthetic-data request could not be completed." });
        throw error;
      } finally {
        if (demoActionPromise.current === task) demoActionPromise.current = null;
      }
    });
    demoActionPromise.current = task;
    return task;
  }, [ownerId, offlineOnly, refreshSnapshot]);

  const projected = partition ? projectPartition(partition) : { snapshot: null, transactions: [], budgets: [] };
  const value = useMemo<WorkspaceContextValue>(() => ({
    ownerId,
    offlineOnly,
    online,
    ready,
    partition,
    snapshot: projected.snapshot,
    transactions: projected.transactions,
    budgets: projected.budgets,
    pendingOperations: partition?.operations ?? [],
    period,
    setPeriod,
    syncStatus,
    syncError,
    demoAction,
    lastSyncedAt: partition?.snapshot?.synced_at || null,
    refreshSnapshot,
    syncNow: syncAndRefresh,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addBudget,
    updateBudgetLimit,
    deleteBudget,
    retryOperation,
    useServerConflict,
    saveConflictAsNew,
    restoreSnapshot,
    refreshAnalysis,
    askAssistant,
    resetDemo,
  }), [ownerId, offlineOnly, online, ready, partition, projected.snapshot, projected.transactions, projected.budgets, period, syncStatus, syncError, demoAction, refreshSnapshot, syncAndRefresh, addTransaction, updateTransaction, deleteTransaction, addBudget, updateBudgetLimit, deleteBudget, retryOperation, useServerConflict, saveConflictAsNew, restoreSnapshot, refreshAnalysis, askAssistant, resetDemo]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error("useWorkspace must be used inside WorkspaceProvider.");
  return context;
}
