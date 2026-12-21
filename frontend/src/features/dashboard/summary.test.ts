import { expect, it } from "vitest";
import { summarize } from "./Dashboard";
const base = {
  posted: "2026-01-05",
  currency: "USD",
  account: "Checking",
  pending: false,
  recurring: false,
};
it("keeps cents exact and excludes categorized transfers", () => {
  const rows = [
    { name: "Costco", amount: 1234, category: null },
    {
      name: "Transfer",
      amount: 9000,
      category: "TRANSFER_OUT_ACCOUNT_TRANSFER",
    },
    { name: "Payroll", amount: -175000, category: "INCOME_WAGES" },
  ].map((r) => ({ ...base, ...r }));
  expect(summarize(rows)).toMatchObject({
    incoming: 175000,
    outgoing: 1234,
    spending: [0, 1234, 0, 0],
    deposits: [rows[2]],
  });
});
