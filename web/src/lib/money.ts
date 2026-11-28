import type { BudgetRecord, BudgetView, TransactionRecord } from "@/lib/types";

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const inrRounded = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatPaise(paise: number, rounded = false): string {
  const safe = Number.isSafeInteger(paise) ? paise : 0;
  return (rounded ? inrRounded : inr).format(safe / 100);
}

export function paiseFromAmount(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isSafeInteger(value)) return value;
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  const paise = Math.round(number * 100);
  return Number.isSafeInteger(paise) ? paise : fallback;
}

export function parseMoneyInput(value: string): number | null {
  const normalized = value.trim().replace(/,/g, "");
  if (!/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(".");
  const paise = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(paise) && paise > 0 ? paise : null;
}

export function amountInputFromPaise(paise: number): string {
  return `${Math.trunc(paise / 100)}.${String(Math.abs(paise % 100)).padStart(2, "0")}`;
}

export function decimalAmountFromPaise(paise: number): string {
  return amountInputFromPaise(paise);
}

export function monthKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function shiftMonth(period: string, delta: number): string {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return monthKey();
  const [year, month] = period.split("-").map(Number);
  const date = new Date(year, month - 1 + delta, 1);
  return monthKey(date);
}

export function monthLabel(period: string): string {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return period;
  const [year, month] = period.split("-").map(Number);
  return new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(new Date(year, month - 1, 1));
}

export function shortMonthLabel(period: string): string {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return period;
  const [year, month] = period.split("-").map(Number);
  return new Intl.DateTimeFormat("en", { month: "short" }).format(new Date(year, month - 1, 1));
}

export function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

export function transactionPaise(record: TransactionRecord): number {
  return Number.isSafeInteger(record.amount_paise)
    ? record.amount_paise
    : paiseFromAmount(record.amount);
}

export function budgetPaise(record: BudgetRecord): number {
  return Number.isSafeInteger(record.limit_paise)
    ? record.limit_paise
    : paiseFromAmount(record.limit);
}

export function selectTransactionsForPeriod(
  records: TransactionRecord[],
  period: string,
): TransactionRecord[] {
  return records.filter((item) => !item.is_deleted && item.transaction_date.startsWith(period));
}

export function sumTransactionPaise(
  records: TransactionRecord[],
  type: "expense" | "income",
): number {
  return records.reduce((total, item) =>
    !item.is_deleted && item.transaction_type === type ? total + transactionPaise(item) : total, 0);
}

export function buildBudgetViews(
  budgets: BudgetRecord[],
  transactions: TransactionRecord[],
  period: string,
): BudgetView[] {
  const periodExpenses = selectTransactionsForPeriod(transactions, period)
    .filter((item) => item.transaction_type === "expense");
  return budgets
    .filter((budget) => !budget.is_deleted && budget.period === period)
    .map((budget) => {
      const spent = periodExpenses.reduce((total, item) => {
        const matches = budget.category === "Overall" || item.category === budget.category;
        return matches ? total + transactionPaise(item) : total;
      }, 0);
      const limit = budgetPaise(budget);
      const utilization = limit > 0 ? (spent / limit) * 100 : 0;
      const status: BudgetView["status"] = utilization >= 100 ? "exceeded" : utilization >= 80 ? "warning" : "safe";
      return {
        ...budget,
        spent_paise: spent,
        remaining_paise: limit - spent,
        utilization,
        status,
      };
    })
    .sort((a, b) => (a.category === "Overall" ? -1 : b.category === "Overall" ? 1 : a.category.localeCompare(b.category)));
}

export interface MonthlySummary {
  expenses: number;
  income: number;
  balance: number;
  previousExpenses: number;
  changePercent: number | null;
  categories: Array<{ category: string; amount: number; percent: number }>;
  daily: Array<{ day: number; amount: number }>;
  trend: Array<{ period: string; expenses: number; income: number }>;
}

export function deriveMonthlySummary(records: TransactionRecord[], period: string): MonthlySummary {
  const current = selectTransactionsForPeriod(records, period);
  const expenses = sumTransactionPaise(current, "expense");
  const income = sumTransactionPaise(current, "income");
  const previousPeriod = shiftMonth(period, -1);
  const previous = selectTransactionsForPeriod(records, previousPeriod);
  const previousExpenses = sumTransactionPaise(previous, "expense");
  const byCategory = new Map<string, number>();
  const byDay = new Map<number, number>();
  for (const item of current) {
    if (item.transaction_type !== "expense") continue;
    const value = transactionPaise(item);
    const category = item.category || "Uncategorised";
    byCategory.set(category, (byCategory.get(category) ?? 0) + value);
    const day = Number(item.transaction_date.slice(8, 10));
    if (Number.isInteger(day)) byDay.set(day, (byDay.get(day) ?? 0) + value);
  }
  const categories = [...byCategory.entries()]
    .map(([category, amount]) => ({ category, amount, percent: expenses ? (amount / expenses) * 100 : 0 }))
    .sort((a, b) => b.amount - a.amount);
  const [year, month] = period.split("-").map(Number);
  const monthDays = new Date(year, month, 0).getDate();
  const daily = Array.from({ length: monthDays }, (_, index) => ({ day: index + 1, amount: byDay.get(index + 1) ?? 0 }));
  const trend = Array.from({ length: 6 }, (_, index) => shiftMonth(period, index - 5)).map((itemPeriod) => {
    const selected = selectTransactionsForPeriod(records, itemPeriod);
    return {
      period: itemPeriod,
      expenses: sumTransactionPaise(selected, "expense") / 100,
      income: sumTransactionPaise(selected, "income") / 100,
    };
  });
  return {
    expenses,
    income,
    balance: income - expenses,
    previousExpenses,
    changePercent: previousExpenses === 0 ? null : ((expenses - previousExpenses) / previousExpenses) * 100,
    categories,
    daily,
    trend,
  };
}
