import type { components } from "../../lib/schema";
import { merchantName } from "./MerchantIcon";

export type Transaction = components["schemas"]["Transaction"];
export type Account = components["schemas"]["Account"];
export type ManualAccount = components["schemas"]["Manual"];
export type Connection = components["schemas"]["Connection"];

export type PeriodMode = "month" | "all" | "week" | "date" | "range" | "sixYears";
export type DirectionFilter = "all" | "inflow" | "outflow" | "recurring";

export interface PeriodState {
  mode: PeriodMode;
  value: string;
  end: string;
}

export interface DashboardStats {
  incoming: number;
  outgoing: number;
  net: number;
  payroll: number;
  recurringCount: number;
  recurringTotal: number;
  transactionCount: number;
  savingsRate: number | null;
}

export interface CategorySummary {
  key: string;
  name: string;
  spent: number;
  income: number;
  count: number;
  share: number;
}

export interface MerchantSummary {
  key: string;
  name: string;
  amount: number;
  count: number;
  share: number;
}

export interface WeeklyBucket {
  label: string;
  inflow: number;
  outflow: number;
  net: number;
}

const TRANSFER_RE = /^(TRANSFER_INTERNAL|TRANSFER_(IN|OUT)_ACCOUNT_TRANSFER|LOAN_PAYMENTS_CREDIT_CARD_PAYMENT)$/;
const PAYROLL_NAME_RE = /payroll|salary|paycheck|direct dep(?:osit)?/i;

export function isInternalTransfer(
  row: Pick<Transaction, "category">,
): boolean {
  return TRANSFER_RE.test(row.category || "");
}

export function isPayrollDeposit(
  row: Pick<Transaction, "amount" | "category" | "name">,
): boolean {
  return (
    row.amount < 0 &&
    (/INCOME_WAGES/.test(row.category || "") || PAYROLL_NAME_RE.test(row.name))
  );
}

export function formatCategoryLabel(raw: string | null | undefined): string {
  if (!raw || !raw.trim()) return "Uncategorized";
  return raw
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function calendarDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function filterByPeriod(
  rows: Transaction[],
  period: PeriodState,
  today = new Date(),
): Transaction[] {
  const { mode, value, end } = period;
  if (mode === "sixYears") {
    const start = new Date(today.getFullYear() - 6, today.getMonth(), 1);
    const lastDay = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
    start.setDate(Math.min(today.getDate(), lastDay));
    return filterByPeriod(rows, { mode: "range", value: calendarDate(start), end: calendarDate(today) });
  }
  if (mode === "month") return rows.filter(row => row.posted.startsWith((value || calendarDate(today).slice(0, 7)) + "-"));
  if (mode === "all") return rows;
  if (mode === "range" && !value && !end) return rows;
  if (mode !== "range" && !value) return rows;

  let first = value;
  let last = value;
  if (mode === "week") {
    const [y, m, d] = value.split("-").map(Number);
    if (!y || !m || !d) return rows;
    const monday = new Date(y, m - 1, d);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    first = calendarDate(monday);
    monday.setDate(monday.getDate() + 6);
    last = calendarDate(monday);
  } else if (mode === "range") {
    last = end;
  }

  return rows.filter((row) => {
    const day = row.posted.slice(0, 10);
    return (!first || day >= first) && (!last || day <= last);
  });
}

export function filterTransactions(
  rows: Transaction[],
  options: {
    account: string | null;
    period: PeriodState;
    direction: DirectionFilter;
    search: string;
  },
): Transaction[] {
  let result = filterByPeriod(rows, options.period);
  if (options.account) {
    result = result.filter((row) => (row.account_key ?? row.account) === options.account);
  }
  if (options.direction === "inflow") {
    result = result.filter((row) => row.amount < 0 && !isInternalTransfer(row));
  } else if (options.direction === "outflow") {
    result = result.filter((row) => row.amount > 0 && !isInternalTransfer(row));
  } else if (options.direction === "recurring") {
    result = result.filter((row) => row.recurring);
  }
  const needle = options.search.trim().toLowerCase();
  if (needle) {
    result = result.filter(
      (row) =>
        row.name.toLowerCase().includes(needle) ||
        (row.account || "").toLowerCase().includes(needle) ||
        formatCategoryLabel(row.category).toLowerCase().includes(needle),
    );
  }
  return result;
}

export function computeStats(rows: Transaction[]): DashboardStats {
  let incoming = 0;
  let outgoing = 0;
  let payroll = 0;
  let recurringCount = 0;
  let recurringTotal = 0;

  for (const row of rows) {
    if (isInternalTransfer(row)) continue;
    if (row.recurring && row.amount > 0) {
      recurringCount += 1;
      recurringTotal += row.amount;
    }
    if (row.amount < 0) {
      incoming -= row.amount;
      if (isPayrollDeposit(row)) payroll -= row.amount;
    } else {
      outgoing += row.amount;
    }
  }

  const net = incoming - outgoing;
  const savingsRate =
    incoming > 0 ? Math.round((net / incoming) * 1000) / 10 : null;

  return {
    incoming,
    outgoing,
    net,
    payroll,
    recurringCount,
    recurringTotal,
    transactionCount: rows.length,
    savingsRate,
  };
}

export function computeCategoryBreakdown(
  rows: Transaction[],
): CategorySummary[] {
  const map = new Map<
    string,
    { name: string; spent: number; income: number; count: number }
  >();
  let totalSpent = 0;

  for (const row of rows) {
    if (isInternalTransfer(row)) continue;
    const name = formatCategoryLabel(row.category);
    const key = name.toLowerCase();
    const entry = map.get(key) || { name, spent: 0, income: 0, count: 0 };
    if (row.amount > 0) {
      entry.spent += row.amount;
      totalSpent += row.amount;
    } else if (row.amount < 0) {
      entry.income -= row.amount;
    }
    entry.count += 1;
    map.set(key, entry);
  }

  return [...map.entries()]
    .map(([key, entry]) => ({
      key,
      ...entry,
      share: totalSpent > 0 ? (100 * entry.spent) / totalSpent : 0,
    }))
    .sort((a, b) => b.spent - a.spent || b.income - a.income);
}

export function computeMerchantBreakdown(
  rows: Transaction[],
): MerchantSummary[] {
  const map = new Map<string, { name: string; amount: number; count: number }>();
  let totalSpent = 0;

  for (const row of rows) {
    if (isInternalTransfer(row) || row.amount <= 0) continue;
    const name = merchantName(row);
    const key = name.toLowerCase();
    const entry = map.get(key) || { name, amount: 0, count: 0 };
    entry.amount += row.amount;
    entry.count += 1;
    totalSpent += row.amount;
    map.set(key, entry);
  }

  return [...map.entries()]
    .map(([key, entry]) => ({
      key,
      ...entry,
      share: totalSpent > 0 ? (100 * entry.amount) / totalSpent : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export function computeDailyFlow(
  rows: Transaction[],
  direction: "Income" | "Expenses",
): { day: string; value: number }[] {
  const days = new Map<string, number>();
  for (const row of rows) {
    if (isInternalTransfer(row)) continue;
    const amount = direction === "Income" ? -row.amount : row.amount;
    days.set(row.posted, (days.get(row.posted) ?? 0) + Math.max(0, amount));
  }
  return [...days.keys()].sort().map(day => ({ day, value: days.get(day)! }));
}

export function computeWeeklyFlow(rows: Transaction[]): WeeklyBucket[] {
  const weeks = new Map<string, WeeklyBucket>();
  for (const row of rows) {
    if (isInternalTransfer(row)) continue;
    const monday = new Date(row.posted + "T00:00:00Z");
    monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
    const label = monday.toISOString().slice(0, 10);
    const bucket = weeks.get(label) ?? { label, inflow: 0, outflow: 0, net: 0 };
    bucket.inflow += Math.max(0, -row.amount);
    bucket.outflow += Math.max(0, row.amount);
    bucket.net -= row.amount;
    weeks.set(label, bucket);
  }
  return [...weeks.values()].sort((a, b) => a.label.localeCompare(b.label));
}
