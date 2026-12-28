import { describe, expect, it } from "vitest";
import {
  computeCategoryBreakdown,
  computeDailyFlow,
  computeMerchantBreakdown,
  computeStats,
  computeWeeklyFlow,
  filterTransactions,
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
    const dailyExpenses = computeDailyFlow(sampleRows, "2026-05", "Expenses");
    expect(dailyExpenses).toHaveLength(31);
    expect(dailyExpenses[2]).toEqual({ day: 3, value: 14520 });
    expect(dailyExpenses[11]).toEqual({ day: 12, value: 0 }); // transfer excluded

    const weekly = computeWeeklyFlow(sampleRows, "2026-05");
    expect(weekly[0]).toMatchObject({ label: "1–7", inflow: 250000, outflow: 16119 });
    expect(weekly[2]).toMatchObject({ label: "15–21", inflow: 0, outflow: 6400 });
  });

  it("formats category labels and resolves merchant aliases", () => {
    expect(formatCategoryLabel("INCOME_WAGES")).toBe("Income Wages");
    expect(formatCategoryLabel(null)).toBe("Uncategorized");
    expect(merchantName({ name: "AMZN Mktp US*1234", category: null })).toBe("Amazon");
  });
});
