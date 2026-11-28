export type TransactionType = "expense" | "income";
export type EntityKind = "transaction" | "budget";
export type SyncAction = "upsert" | "delete";
export type OperationState = "queued" | "inflight" | "conflict" | "failed";

export interface AuthUser {
  id: string;
  name: string;
}

export interface AuthMeResponse {
  user: AuthUser | null;
  durable_storage: boolean;
}

export interface TransactionRecord {
  id: number | null;
  sync_id: string;
  revision: number;
  is_deleted: boolean;
  description: string;
  amount: number;
  amount_paise: number;
  transaction_type: TransactionType;
  category: string;
  transaction_date: string;
  merchant: string;
  notes: string;
  category_source: string;
  is_demo: boolean;
}

export interface BudgetRecord {
  id: number | null;
  sync_id: string;
  revision: number;
  is_deleted: boolean;
  period: string;
  category: string;
  limit: number;
  limit_paise: number;
  is_demo: boolean;
}

export interface SyncSnapshot {
  owner_id: string;
  version: number;
  transactions: TransactionRecord[];
  budgets: BudgetRecord[];
  synced_at: string;
}

export interface TransactionInput {
  description: string;
  amount: string;
  transaction_date: string;
  transaction_type: TransactionType;
  category: string;
  merchant: string;
  notes: string;
}

export interface BudgetInput {
  period: string;
  category: string;
  limit: string;
}

export type OperationData = TransactionInput | BudgetInput;

export interface SyncOperation {
  op_id: string;
  entity: EntityKind;
  sync_id: string;
  action: SyncAction;
  base_revision: number;
  data: OperationData;
  created_at: number;
  state: OperationState;
  attempted?: boolean;
  error?: string;
  conflict_record?: TransactionRecord | BudgetRecord;
}

export interface OwnerPartition {
  ownerId: string;
  snapshot: SyncSnapshot | null;
  operations: SyncOperation[];
  updatedAt: string;
}

export interface SyncResultItem {
  op_id: string;
  status: "applied" | "conflict";
  record?: TransactionRecord | BudgetRecord;
}

export interface SyncResponse {
  results: SyncResultItem[];
  snapshot: SyncSnapshot;
}

export interface BudgetView extends BudgetRecord {
  spent_paise: number;
  remaining_paise: number;
  utilization: number;
  status: "safe" | "warning" | "exceeded";
}

export interface AnomalyResponse {
  items: Array<{
    id: number;
    description: string;
    amount: number;
    category: string;
    transaction_date: string;
    reason: string;
    is_demo: boolean;
  }>;
  method: string;
  note: string;
}

export interface ForecastResponse {
  prediction: number | null;
  target_period: string;
  method: string;
  history: Array<{ period: string; expenses: number }>;
  note: string;
  history_months: number;
  range: { low: number; high: number } | null;
}

export interface AssistantResponse {
  answer: string;
  intent: string;
  tools: string[];
  trace: Array<{ step: string; detail: string }>;
  results: Record<string, unknown>;
  warnings: string[];
  verified: boolean;
}

export interface AssistantHistoryItem {
  id: number;
  query: string;
  intent: string;
  tools: string[];
  response_summary: string;
  created_at: string;
}

export interface RestorePreview {
  token: string;
  transaction_count: number;
  budget_count: number;
  current_version: number;
  expires_at: string;
}

export interface RecoveryItem {
  id: string;
  created_at: string;
  transaction_count: number;
  budget_count: number;
}
