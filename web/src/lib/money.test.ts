import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildBudgetViews, deriveMonthlySummary, formatPaise, parseMoneyInput } from "@/lib/money";
import type { BudgetRecord, TransactionRecord } from "@/lib/types";

const transaction = (overrides: Partial<TransactionRecord> = {}): TransactionRecord => ({
  id: 1,
  sync_id: "tx-1",
  revision: 1,
  is_deleted: false,
  description: "Groceries",
  amount: 12.34,
  amount_paise: 1234,
  transaction_type: "expense",
  category: "Food",
  transaction_date: "2026-11-04",
  merchant: "Market",
  notes: "",
  category_source: "user",
  is_demo: false,
  ...overrides,
});
const budget = (overrides: Partial<BudgetRecord> = {}): BudgetRecord => ({
  id: 1,
  sync_id: "budget-1",
  revision: 1,
  is_deleted: false,
  period: "2026-11",
  category: "Food",
  limit: 20,
  limit_paise: 2000,
  is_demo: false,
  ...overrides,
});

describe("money helpers", () => {
  it("parses rupees into integer paise without accepting excess precision", () => {
    assert.equal(parseMoneyInput("1,234.50"), 123450);
    assert.equal(parseMoneyInput("0.05"), 5);
    assert.equal(parseMoneyInput("5.001"), null);
    assert.equal(parseMoneyInput("-1"), null);
    assert.equal(parseMoneyInput("0.00"), null);
  });

  it("formats money and derives monthly totals from paise", () => {
    assert.equal(formatPaise(123450), "₹1,234.50");
    const records = [
      transaction(),
      transaction({ sync_id: "tx-2", amount_paise: 765, amount: 7.65, transaction_type: "income", category: "Salary" }),
      transaction({ sync_id: "tx-3", amount_paise: 5000, amount: 50, transaction_date: "2026-10-02" }),
      transaction({ sync_id: "tx-4", is_deleted: true, amount_paise: 9000, amount: 90 }),
    ];
    const summary = deriveMonthlySummary(records, "2026-11");
    assert.equal(summary.expenses, 1234);
    assert.equal(summary.income, 765);
    assert.equal(summary.balance, -469);
    assert.equal(summary.previousExpenses, 5000);
    assert.equal(summary.changePercent, -75.32);
    assert.deepEqual(summary.categories[0], { category: "Food", amount: 1234, percent: 100 });
  });

  it("uses the same paise totals for safe, warning, and exceeded budgets", () => {
    const records = [transaction({ amount_paise: 1600, amount: 16 })];
    const [view] = buildBudgetViews([budget()], records, "2026-11");
    assert.equal(view.spent_paise, 1600);
    assert.equal(view.remaining_paise, 400);
    assert.equal(view.utilization, 80);
    assert.equal(view.status, "warning");
    assert.equal(buildBudgetViews([budget({ limit_paise: 1500, limit: 15 })], records, "2026-11")[0].status, "exceeded");
    assert.equal(buildBudgetViews([budget({ limit_paise: 2500, limit: 25 })], records, "2026-11")[0].status, "safe");
  });
});
