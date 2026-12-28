import { describe, expect, it } from "vitest";
import {
  computeCategoryBreakdown,
  computeDailyFlow,
  computeMerchantBreakdown,
  computeStats,
  computeWeeklyFlow,
  filterTransactions,
  filterByPeriod,
  formatCategoryLabel,
  type Transaction,
} from "./analytics";
import { merchantName } from "./MerchantIcon";

const base: Omit<Transaction, "name" | "amount" | "category"> = {
  posted: "2026-05-05",
  currency: "USD",
  account: "Checking",
  pending: false,
  recurring: false,
};

const sampleRows: Transaction[] = [
  { ...base, posted: "2026-05-01", name: "Payroll Direct Deposit", amount: -250000, category: "INCOME_WAGES" },
  { ...base, posted: "2026-05-03", name: "Costco Wholesale", amount: 14520, category: "FOOD_AND_DRINK_GROCERIES" },
  { ...base, posted: "2026-05-06", name: "Netflix.com", amount: 1599, category: "ENTERTAINMENT_TV_AND_MOVIES", recurring: true },
  { ...base, posted: "2026-05-12", name: "Transfer to Savings", amount: 50000, category: "TRANSFER_OUT_ACCOUNT_TRANSFER" },
  { ...base, posted: "2026-05-18", name: "Walmart Supercenter", amount: 6400, category: "FOOD_AND_DRINK_GROCERIES", account: "Sapphire Card" },
];

describe("dashboard analytics", () => {
  it("computes exact integer-cent stats and excludes internal transfers", () => {
    const stats = computeStats(sampleRows);
    expect(stats.incoming).toBe(250000);
    expect(stats.outgoing).toBe(22519);
    expect(stats.net).toBe(227481);
    expect(stats.payroll).toBe(250000);
    expect(stats.recurringCount).toBe(1);
    expect(stats.recurringTotal).toBe(1599);
    expect(stats.transactionCount).toBe(5);
  });

  it("filters by account, period window, direction, and search query", () => {
    expect(
      filterTransactions(sampleRows, {
        account: "Sapphire Card",
        period: { mode: "all", value: "", end: "" },
        direction: "all",
        search: "",
      }),
    ).toHaveLength(1);

    expect(
      filterTransactions(sampleRows, {
        account: null,
        period: { mode: "range", value: "2026-05-01", end: "2026-05-06" },
        direction: "outflow",
        search: "",
      }),
    ).toHaveLength(2);

    expect(
      filterTransactions(sampleRows, {
        account: null,
        period: { mode: "all", value: "", end: "" },
        direction: "recurring",
        search: "netflix",
      }),
    ).toHaveLength(1);
  });

  it("scopes salary, spending and recurring bills to the selected account and calendar month", () => {
    const rows = [...sampleRows, { ...sampleRows[2], posted: "2026-06-01" },
      { ...sampleRows[0], recurring: true }];
    const scoped = filterTransactions(rows, {
      account: "Checking", period: { mode: "month", value: "2026-05", end: "" },
      direction: "all", search: "",
    });
    expect(computeStats(scoped)).toMatchObject({
      payroll: 500000, outgoing: 16119, recurringTotal: 1599, recurringCount: 1,
    });
  });

  it("includes both six-year boundaries and isolates accounts with identical names", () => {
    const rows = ["2020-12-27", "2020-12-28", "2026-12-28", "2026-12-29"].map(
      (posted, index) => ({ ...sampleRows[1], posted, account_key: String(index) }),
    );
    const history = filterByPeriod(rows, { mode: "sixYears", value: "", end: "" }, new Date(2026, 11, 28));
    expect(history).toEqual(rows.slice(1, 3));
    expect(filterTransactions([...history, { ...sampleRows[3], account_key: "1" }], {
      account: "1", period: { mode: "all", value: "", end: "" }, direction: "outflow", search: "",
    })).toEqual([rows[1]]);
  });

  it("aggregates category and merchant breakdowns without transfers", () => {
    const categories = computeCategoryBreakdown(sampleRows);
    expect(categories[0]).toMatchObject({
      name: "Food And Drink Groceries",
      spent: 20920,
      count: 2,
    });
    expect(categories.find((c) => c.name.includes("Transfer"))).toBeUndefined();

    const merchants = computeMerchantBreakdown(sampleRows);
    expect(merchants.map((m) => m.name)).toEqual(["Costco", "Walmart", "Netflix"]);
    expect(merchants[0].amount).toBe(14520);
  });

  it("builds daily and weekly cash-flow series accurately", () => {
    const rows = [...sampleRows, { ...sampleRows[1], posted: "2026-06-03", category: "TRANSFER_OUT_WITHDRAWAL" }];
    const filtered = filterTransactions(rows, {
      account: null, period: { mode: "range", value: "2026-05-03", end: "2026-06-03" },
      direction: "all", search: "",
    });
    const daily = computeDailyFlow(filtered, "Expenses");
    expect(daily).toContainEqual({ day: "2026-05-03", value: 14520 });
    expect(daily).toContainEqual({ day: "2026-06-03", value: 14520 });
    expect(computeStats(filtered).outgoing).toBe(37039);
    const weekly = computeWeeklyFlow(filtered);
    expect(weekly[0]).toMatchObject({ label: "2026-04-27", outflow: 14520 });
    expect(weekly.at(-1)).toMatchObject({ label: "2026-06-01", outflow: 14520 });
  });

  it("formats category labels and resolves merchant aliases", () => {
    expect(formatCategoryLabel("INCOME_WAGES")).toBe("Income Wages");
    expect(formatCategoryLabel(null)).toBe("Uncategorized");
    expect(merchantName({ name: "AMZN Mktp US*1234", category: null })).toBe("Amazon");
  });
});
