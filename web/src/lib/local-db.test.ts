import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { projectPartition } from "@/lib/local-db";
import type { OwnerPartition, SyncSnapshot, TransactionRecord } from "@/lib/types";

const serverTransaction: TransactionRecord = {
  id: 41,
  sync_id: "server-tx",
  revision: 3,
  is_deleted: false,
  description: "Old description",
  amount: 9.5,
  amount_paise: 950,
  transaction_type: "expense",
  category: "Food",
  transaction_date: "2026-11-04",
  merchant: "Market",
  notes: "",
  category_source: "user",
  is_demo: false,
};
const snapshot: SyncSnapshot = {
  owner_id: "owner-a",
  version: 10,
  transactions: [serverTransaction],
  budgets: [],
  synced_at: "2026-11-28T10:00:00Z",
};
const basePartition = (operations: OwnerPartition["operations"]): OwnerPartition => ({
  ownerId: "owner-a",
  snapshot,
  operations,
  updatedAt: "2026-11-28T10:01:00Z",
});

describe("owner snapshot projection", () => {
  it("projects a queued edit by stable sync_id without replacing the server snapshot", () => {
    const projected = projectPartition(basePartition([{
      op_id: "op-edit",
      entity: "transaction",
      sync_id: "server-tx",
      action: "upsert",
      base_revision: 3,
      data: {
        description: "Updated description",
        amount: "12.75",
        transaction_date: "2026-11-06",
        transaction_type: "expense",
        category: "Food",
        merchant: "Market",
        notes: "edited offline",
      },
      created_at: 1,
      state: "queued",
    }]));
    assert.equal(projected.transactions.length, 1);
    assert.equal(projected.transactions[0].sync_id, "server-tx");
    assert.equal(projected.transactions[0].description, "Updated description");
    assert.equal(projected.transactions[0].amount_paise, 1275);
    assert.equal(projected.snapshot.transactions[0].description, "Old description");
  });

  it("keeps a pending delete hidden locally while retaining the server record for recovery until acknowledgment", () => {
    const projected = projectPartition(basePartition([{
      op_id: "op-delete",
      entity: "transaction",
      sync_id: "server-tx",
      action: "delete",
      base_revision: 3,
      data: {
        description: "Old description",
        amount: "9.50",
        transaction_date: "2026-11-04",
        transaction_type: "expense",
        category: "Food",
        merchant: "Market",
        notes: "",
      },
      created_at: 1,
      state: "queued",
    }]));
    assert.equal(projected.transactions.length, 0);
    assert.equal(projected.snapshot.transactions[0].is_deleted, false);
    assert.equal(projected.snapshot.transactions[0].revision, 3);
  });
});
