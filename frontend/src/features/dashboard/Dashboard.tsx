import { useState, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { usePlaidLink } from "react-plaid-link";
import type { components } from "../../lib/schema";
import { client } from "../../lib/client";
import { Palette } from "../../components/Palette";
import GlassCard from "../../components/GlassCard";
import { money } from "../../components/Amount";
import AccountDeck from "./AccountDeck";
import CategoryBreakdown from "./CategoryBreakdown";
import FlowInsights from "./FlowInsights";
import MerchantIcon from "./MerchantIcon";
import PeriodFilter from "./PeriodFilter";
import StatsCards from "./StatsCards";
import TransactionDetailModal from "./TransactionDetailModal";
import {
  computeCategoryBreakdown,
  computeDailyFlow,
  computeMerchantBreakdown,
  computeStats,
  computeWeeklyFlow,
  filterTransactions,
  formatCategoryLabel,
  type DirectionFilter,
  type PeriodState,
} from "./analytics";
import "../../dashboard.css";

type Transaction = components["schemas"]["Transaction"];

const categories = [
  ["Walmart", /walmart|wal[ -]mart/i],
  ["Costco", /costco/i],
  [
    "Indian groceries",
    /patel bro(?:s|thers)|india(?:n)? (?:grocer|market|bazaar|cash)|apna bazar|subzi mandi|triveni supermarket/i,
  ],
  ["Others", /.*/],
] as const;

export function summarize(rows: Transaction[]) {
  const spending = [0, 0, 0, 0];
  const deposits: Transaction[] = [];
  let incoming = 0;
  for (const row of rows) {
    if (
      /^(TRANSFER_|LOAN_PAYMENTS_CREDIT_CARD_PAYMENT)/.test(row.category || "")
    )
      continue;
    const cents = row.amount;
    if (cents < 0) {
      incoming -= cents;
      if (
        /INCOME_WAGES/.test(row.category || "") ||
        /payroll|salary|paycheck|direct dep(?:osit)?/i.test(row.name)
      )
        deposits.push(row);
    } else {
      spending[categories.findIndex(([, pattern]) => pattern.test(row.name))] +=
        cents;
    }
  }
  return {
    incoming,
    spending,
    deposits,
    outgoing: spending.reduce((a, b) => a + b, 0),
  };
}

const DEFAULT_PERIOD: PeriodState = { mode: "all", value: "", end: "" };

export default function Dashboard({
  logout,
  signingOut,
  error: sessionError,
}: {
  logout: () => void;
  signingOut: boolean;
  error?: string;
}) {
  const [chartDirection, setChartDirection] = useState<"Income" | "Expenses">(
    "Expenses",
  );
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState<string | null>(null);
  const [period, setPeriod] = useState<PeriodState>(DEFAULT_PERIOD);
  const [txDirection, setTxDirection] = useState<DirectionFilter>("all");
  const [activeTransaction, setActiveTransaction] =
    useState<Transaction | null>(null);

  const today = new Date();
  const [month, setMonth] = useState(
    () =>
      today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0"),
  );
  const [error, setError] = useState("");
  const [linkToken, setToken] = useState<string | null>(null);
  const [renewing, setRenewing] = useState(false);
  const [busy, setBusy] = useState(false);

  const query = useQuery({
    queryKey: ["banking", month],
    queryFn: async () =>
      (await client.GET("/api/banking", { params: { query: { month } } }))
        .data!,
    refetchInterval: 15000,
  });
  const data = query.data;
  const loadError = query.error?.message;

  const { open, ready: linkReady } = usePlaidLink({
    token: linkToken ?? "",
    onExit: () => {
      setBusy(false);
      setToken(null);
    },
    onSuccess: async (token) => {
      try {
        if (!renewing && !token)
          throw new Error("Missing bank authorization. Try again.");
        if (!renewing && token)
          await client.POST("/api/banking/exchange", {
            body: { public_token: token },
          });
        await query.refetch();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Connection failed");
      } finally {
        setBusy(false);
        setToken(null);
      }
    },
  });

  useEffect(() => {
    if (linkToken && linkReady) open();
  }, [linkToken, linkReady, open]);

  async function openLink(id?: string) {
    setBusy(true);
    setError("");
    setRenewing(Boolean(id));
    try {
      const res = id
        ? await client.POST("/api/banking/{item_id}/renew", {
            params: { path: { item_id: id } },
          })
        : await client.POST("/api/banking/link");
      setToken(res.data!.link_token);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Connection failed");
      setBusy(false);
    }
  }

  const allRows = useMemo(() => data?.activity || [], [data?.activity]);
  const filteredRows = useMemo(
    () =>
      filterTransactions(allRows, {
        account: selectedAccount,
        period,
        direction: txDirection,
        search,
      }),
    [allRows, selectedAccount, period, txDirection, search],
  );

  const stats = useMemo(() => computeStats(filteredRows), [filteredRows]);
  const { deposits } = useMemo(() => summarize(filteredRows), [filteredRows]);
  const categoryBreakdown = useMemo(
    () => computeCategoryBreakdown(filteredRows),
    [filteredRows],
  );
  const merchantBreakdown = useMemo(
    () => computeMerchantBreakdown(filteredRows),
    [filteredRows],
  );
  const dailyData = useMemo(
    () => computeDailyFlow(filteredRows, month, chartDirection),
    [filteredRows, month, chartDirection],
  );
  const weeklyBuckets = useMemo(
    () => computeWeeklyFlow(filteredRows, month),
    [filteredRows, month],
  );

  const ready = Boolean(
    data?.connections.some((item) => item.synced_at) || allRows.length > 0,
  );

  const card = data?.accounts.find(
    (a) =>
      a.subtype === "credit card" &&
      a.currency === "USD" &&
      (!selectedAccount || a.name === selectedAccount),
  );
  const remaining =
    card?.available ??
    (card?.credit_limit != null && card.balance != null
      ? card.credit_limit - card.balance
      : null);
  const fraction = (
    value: number | null | undefined,
    total: number | null | undefined,
  ) =>
    total && total > 0
      ? Math.max(0, Math.min(100, (100 * (value ?? 0)) / total))
      : 0;

  const hasActiveFilters = Boolean(
    selectedAccount ||
      period.mode !== "all" ||
      txDirection !== "all" ||
      search.trim(),
  );

  function resetFilters() {
    setSelectedAccount(null);
    setPeriod(DEFAULT_PERIOD);
    setTxDirection("all");
    setSearch("");
  }

  return (
    <main className="desk">
      <nav className="dock" aria-label="Workspace shortcuts">
        <i aria-hidden="true">V</i>
        {[
          ["#overview", "▦", "Overview"],
          ["#banks", "⊞", "Bank connections"],
          ["#cashflow", "▥", "Cash flow"],
          ["#activity", "≡", "Transactions"],
        ].map(([href, icon, label]) => (
          <a key={href} href={href} title={label} aria-label={label}>
            {icon}
          </a>
        ))}
        <button
          onClick={logout}
          disabled={signingOut}
          title="Sign out"
          aria-label="Sign out"
        >
          ↪
        </button>
      </nav>
      <div className="deskBody">
        <header className="mast">
          <b>VaultOS</b>
          <Palette />
          <nav aria-label="Dashboard sections">
            <a href="#overview">Dashboard</a>
            <a href="#cashflow">Cash flow</a>
            <a href="#activity">Activity</a>
          </nav>
          <label>
            Statement month
            <input
              type="month"
              value={month}
              onChange={(e) => {
                if (e.target.value && month !== e.target.value) {
                  setMonth(e.target.value);
                  setPeriod(DEFAULT_PERIOD);
                }
              }}
            />
          </label>
        </header>
        {[loadError, error, sessionError].filter(Boolean).map((message) => (
          <p key={message} role="alert">
            {message}
          </p>
        ))}

        <div className="deskGrid">
          <section id="overview">
            <div className="overviewHead">
              <h1>Financial overview</h1>
              <small>
                {filteredRows.length} of {allRows.length} transactions shown
              </small>
            </div>

            <PeriodFilter
              month={month}
              period={period}
              direction={txDirection}
              selectedAccount={selectedAccount}
              hasActiveFilters={hasActiveFilters}
              onPeriodChange={setPeriod}
              onDirectionChange={setTxDirection}
              onReset={resetFilters}
            />

            <div className="topCards">
              <AccountDeck
                accounts={data?.accounts || []}
                manual={data?.manual || []}
                connections={data?.connections || []}
                selectedAccount={selectedAccount}
                busy={busy}
                onSelectAccount={setSelectedAccount}
                onConnectBank={() => openLink()}
                onRenewConnection={(id) => openLink(id)}
                onStatementImported={() => query.refetch()}
              />
              <StatsCards stats={stats} hasData={ready} />
            </div>

            <FlowInsights
              month={month}
              direction={chartDirection}
              onDirectionChange={setChartDirection}
              hasData={ready}
              incoming={stats.incoming}
              outgoing={stats.outgoing}
              dailyData={dailyData}
              weeklyBuckets={weeklyBuckets}
              categories={categoryBreakdown}
              merchants={merchantBreakdown}
            />

            <CategoryBreakdown
              categories={categoryBreakdown}
              hasData={ready}
            />
          </section>

          <aside className="rightStack">
            <GlassCard className="cardFace">
              <h2>Available credit</h2>
              <strong>{money(remaining)}</strong>
              <small>of {money(card?.credit_limit)} total limit</small>
              <div className="track">
                <i
                  style={{
                    width: fraction(remaining, card?.credit_limit) + "%",
                  }}
                />
              </div>
              <p>{card?.name || "No linked credit card"}</p>
            </GlassCard>

            <GlassCard>
              <h2>Salary & direct deposits</h2>
              {deposits.length ? (
                deposits.map((t, i) => (
                  <button
                    type="button"
                    className="entry entryButton"
                    key={`${t.posted}-${t.name}-${i}`}
                    onClick={() => setActiveTransaction(t)}
                  >
                    <div className="entryLead">
                      <MerchantIcon transaction={t} />
                      <span>
                        {t.name}
                        <small>
                          {t.posted}
                          {t.recurring ? " · Recurring" : ""}
                        </small>
                      </span>
                    </div>
                    <b className="inflowText">{money(-Number(t.amount))}</b>
                  </button>
                ))
              ) : (
                <p>No deposits to display.</p>
              )}
            </GlassCard>

            <GlassCard id="activity">
              <div className="cardTitle">
                <h2>Recent activity</h2>
                <small>{filteredRows.length} items</small>
              </div>
              <input
                aria-label="Search transactions"
                type="search"
                placeholder="Search merchant, account, or category"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {filteredRows.slice(0, showAll ? undefined : 8).map((t, i) => {
                const isIncome = t.amount < 0;
                return (
                  <button
                    type="button"
                    className="entry entryButton"
                    key={`${t.posted}-${t.name}-${t.amount}-${i}`}
                    onClick={() => setActiveTransaction(t)}
                  >
                    <div className="entryLead">
                      <MerchantIcon transaction={t} />
                      <span>
                        <span className="entryName">{t.name}</span>
                        <small>
                          {t.posted}
                          {t.account ? ` · ${t.account}` : ""}
                          {t.category
                            ? ` · ${formatCategoryLabel(t.category)}`
                            : ""}
                          {t.recurring ? " · Recurring" : ""}
                        </small>
                      </span>
                    </div>
                    <b className={isIncome ? "inflowText" : "outflowText"}>
                      {money(-Number(t.amount))}
                    </b>
                  </button>
                );
              })}
              {!filteredRows.length && (
                <p>
                  {hasActiveFilters
                    ? "No matching transactions."
                    : "No transactions to display."}
                </p>
              )}
              {filteredRows.length > 8 && (
                <button
                  type="button"
                  className="viewAllBtn"
                  onClick={() => setShowAll(!showAll)}
                >
                  {showAll
                    ? "Show less"
                    : `View all (${filteredRows.length})`}
                </button>
              )}
            </GlassCard>
          </aside>
        </div>
      </div>

      <TransactionDetailModal
        transaction={activeTransaction}
        onClose={() => setActiveTransaction(null)}
      />
    </main>
  );
}
