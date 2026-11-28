import "fake-indexeddb/auto";
import { it } from "node:test";
import assert from "node:assert/strict";
import { queueOperation, markInflight, markBatchError, recoverInterruptedOperations, selectSyncBatch, applySyncResponse, replacePartitionAfterRestore, readPartition } from "@/lib/local-db";
import type { SyncSnapshot, TransactionInput } from "@/lib/types";

Object.defineProperty(globalThis, "window", { value: globalThis, configurable: true });
const input = (description = "Meal"): TransactionInput => ({ description, amount: "12.34", transaction_date: "2026-11-04", transaction_type: "expense", category: "Food", merchant: "", notes: "" });
const empty = (owner: string): SyncSnapshot => ({ owner_id: owner, version: 0, synced_at: "", transactions: [], budgets: [] });

it("recovers interrupted inflight work and never changes an uncertain operation's contents or identity", async () => {
  const owner = crypto.randomUUID(), id = crypto.randomUUID();
  const created = await queueOperation(owner, "transaction", id, "upsert", input("Original"));
  const first = created.operations[0];
  await markInflight(owner, [first.op_id]);
  const recovered = await recoverInterruptedOperations(owner);
  assert.equal(recovered.operations[0].state, "queued");
  assert.equal(recovered.operations[0].attempted, true);
  await markBatchError(owner, [first.op_id], "Network response lost", false);
  const edited = await queueOperation(owner, "transaction", id, "upsert", input("Newer edit"));
  assert.equal(edited.operations.length, 2);
  assert.equal((edited.operations[0].data as TransactionInput).description, "Original");
  assert.equal(edited.operations[0].op_id, first.op_id);
  assert.deepEqual(selectSyncBatch(edited.operations).map(op => op.op_id), [first.op_id]);
  const record = { ...input("Original"), id: 1, sync_id: id, revision: 1, is_deleted: false, amount: 12.34, amount_paise: 1234, category_source: "user", is_demo: false };
  const accepted = await applySyncResponse(owner, { results: [{ op_id: first.op_id, status: "applied", record: { ...record, amount: 12.34 } }], snapshot: { ...empty(owner), version: 1, transactions: [{ ...record, amount: 12.34 }] } });
  assert.equal(accepted.operations.length, 1);
  assert.equal(accepted.operations[0].base_revision, 1);
  assert.equal((accepted.operations[0].data as TransactionInput).description, "Newer edit");
});

it("corrects explicitly rejected inputs with a new operation ID", async () => {
  const owner = crypto.randomUUID(), id = crypto.randomUUID();
  const first = (await queueOperation(owner, "transaction", id, "upsert", input())).operations[0];
  await markInflight(owner, [first.op_id]);
  await markBatchError(owner, [first.op_id], "Invalid input", true);
  const fixed = await queueOperation(owner, "transaction", id, "upsert", input("Corrected"));
  assert.equal(fixed.operations.length, 1);
  assert.notEqual(fixed.operations[0].op_id, first.op_id);
  assert.equal(fixed.operations[0].attempted, false);
});

it("preserves edits from another tab while applying a restore snapshot", async () => {
  const owner = crypto.randomUUID();
  await queueOperation(owner, "transaction", crypto.randomUUID(), "upsert", input("During restore"));
  await replacePartitionAfterRestore(owner, { ...empty(owner), version: 20 });
  const state = await readPartition(owner);
  assert.equal(state.snapshot?.version, 20);
  assert.equal(state.operations.length, 1);
});

it("queues a dependent delete rather than cancelling an uncertain server create", async () => {
  const owner = crypto.randomUUID(), id = crypto.randomUUID();
  const first = (await queueOperation(owner, "transaction", id, "upsert", input())).operations[0];
  await markInflight(owner, [first.op_id]);
  await markBatchError(owner, [first.op_id], "Response lost", false);
  await queueOperation(owner, "transaction", id, "upsert", input("Edited"));
  const deleted = await queueOperation(owner, "transaction", id, "delete", input("Edited"));
  assert.equal(deleted.operations.length, 2);
  assert.equal(deleted.operations[0].action, "upsert");
  assert.equal(deleted.operations[1].action, "delete");
  assert.deepEqual(selectSyncBatch(deleted.operations).map(op => op.op_id), [first.op_id]);
});

it("does not rebase an already attempted request when another result is acknowledged", async () => {
  const owner = crypto.randomUUID(), id = crypto.randomUUID();
  const first = (await queueOperation(owner, "transaction", id, "upsert", input())).operations[0];
  await markInflight(owner, [first.op_id]);
  await queueOperation(owner, "transaction", id, "upsert", input("Dependent"));
  const second = (await readPartition(owner)).operations[1];
  await markInflight(owner, [second.op_id]);
  const record = { ...input(), amount: 12.34, id: 1, sync_id: id, revision: 3, is_deleted: false, amount_paise: 1234, category_source: "user", is_demo: false };
  const updated = await applySyncResponse(owner, { results: [{ op_id: first.op_id, status: "applied", record }], snapshot: { ...empty(owner), version: 3, transactions: [record] } });
  assert.equal(updated.operations[0].op_id, second.op_id);
  assert.equal(updated.operations[0].base_revision, 0);
  assert.equal(updated.operations[0].attempted, true);
});

it("keeps the newer accepted snapshot when a restore response arrives late", async () => {
  const owner = crypto.randomUUID();
  await replacePartitionAfterRestore(owner, { ...empty(owner), version: 30 });
  await replacePartitionAfterRestore(owner, { ...empty(owner), version: 20 });
  assert.equal((await readPartition(owner)).snapshot?.version, 30);
});

it("marks the current persisted contents atomically before constructing the outgoing request", async () => {
  const owner = crypto.randomUUID(), id = crypto.randomUUID();
  const provisional = (await queueOperation(owner, "transaction", id, "upsert", input("Provisional"))).operations[0];
  await queueOperation(owner, "transaction", id, "upsert", input("Edited before attempt"));
  const marked = await markInflight(owner, [provisional.op_id]);
  assert.equal((marked.operations[0].data as TransactionInput).description, "Edited before attempt");
  assert.equal(marked.operations[0].attempted, true);
  const later = await queueOperation(owner, "transaction", id, "upsert", input("After attempt"));
  assert.equal(later.operations.length, 2);
  assert.notEqual(later.operations[1].op_id, provisional.op_id);
});
