import { useState, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { usePlaidLink } from "react-plaid-link";
import type { components } from "../../lib/schema";
import { client } from "../../lib/client";
import GlassCard from "../../components/GlassCard";
import { money } from "../../components/Amount";
import AccountDeck from "./AccountDeck";
import CategoryBreakdown from "./CategoryBreakdown";
import MerchantIcon from "./MerchantIcon";
import PeriodFilter from "./PeriodFilter";
import StatsCards from "./StatsCards";
import TransactionDetailModal from "./TransactionDetailModal";
import {
  computeCategoryBreakdown,
  calendarDate,
  computeStats,
  filterTransactions,
  isInternalTransfer,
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
      isInternalTransfer(row)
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

function currentMonth(): PeriodState {
  return { mode: "month", value: calendarDate(new Date()).slice(0, 7), end: "" };
}

export default function Dashboard({
  logout,
  signingOut,
  error: sessionError,
}: {
  logout: () => void;
  signingOut: boolean;
  error?: string;
}) {
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(50);
  const [selectedAccount, setSelectedAccount] = useState<string | null>(null);
  const [period, setPeriod] = useState<PeriodState>(currentMonth);
  const [txDirection, setTxDirection] = useState<DirectionFilter>("all");
  const [activeTransaction, setActiveTransaction] =
    useState<Transaction | null>(null);

  const [error, setError] = useState("");
  const [linkToken, setToken] = useState<string | null>(null);
  const [renewing, setRenewing] = useState(false);
  const [busy, setBusy] = useState(false);

  const query = useQuery({
    queryKey: ["banking"],
    queryFn: async () =>
      (await client.GET("/api/banking"))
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
  const accountRows = useMemo(() => selectedAccount
    ? allRows.filter(row => (row.account_key ?? row.account) === selectedAccount)
    : allRows, [allRows, selectedAccount]);
  const firstStoredDate = accountRows.at(-1)?.posted;
  const lastStoredDate = accountRows[0]?.posted;
  const rangeExtendsPastHistory = period.mode === "range" && (
    (firstStoredDate && period.value && period.value < firstStoredDate) ||
    (lastStoredDate && period.end && period.end > lastStoredDate)
  );
  const filteredRows = useMemo(
    () =>
      filterTransactions(accountRows, {
        account: null,
        period,
        direction: txDirection,
        search: "",
      }),
    [accountRows, period, txDirection],
  );

  const accountLabel = data?.accounts.find(a => (a.account_key ?? a.name) === selectedAccount)?.name
    ?? data?.manual.find(a => JSON.stringify([a.bank, a.nickname, a.kind]) === selectedAccount)?.nickname
    ?? null;
  const stats = useMemo(() => computeStats(filteredRows), [filteredRows]);
  const { deposits } = useMemo(() => summarize(filteredRows), [filteredRows]);
  const categoryBreakdown = useMemo(
    () => computeCategoryBreakdown(filteredRows),
    [filteredRows],
  );
  const recurring = filteredRows.filter(row => row.recurring && row.amount > 0 && !isInternalTransfer(row));
  const history = useMemo(() => filterTransactions(filteredRows, {
    account: null, period: { mode: "all", value: "", end: "" }, direction: "all", search,
  }), [filteredRows, search]);
  const ready = Boolean(
    data?.connections.some((item) => item.synced_at) || allRows.length > 0,
  );

  const hasActiveFilters = Boolean(
    selectedAccount ||
      period.mode !== "month" || period.value !== currentMonth().value ||
      txDirection !== "all" ||
      search.trim(),
  );

  function resetFilters() {
    setSelectedAccount(null);
    setPeriod(currentMonth);
    setTxDirection("all");
    setSearch("");
  }

  return (
    <main className="desk">
      <div className="deskBody">
        <header className="mast">
          <b>VaultOS</b>
          <nav aria-label="Dashboard sections">
            <a href="#overview">Dashboard</a>
            <a href="#spending">Spending</a>
            <a href="#recurring">Bills</a>
            <a href="#banks">Accounts</a>
            <a href="#activity">Activity</a>
          </nav>
          <button type="button" onClick={logout} disabled={signingOut}>Sign out</button>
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
                {accountLabel ?? "All accounts"}
              </small>
            </div>

            <PeriodFilter
              period={period}
              direction={txDirection}
              selectedAccount={accountLabel}
              hasActiveFilters={hasActiveFilters}
              onPeriodChange={setPeriod}
              onDirectionChange={setTxDirection}
              onReset={resetFilters}
            />

            {(period.mode === "all" || rangeExtendsPastHistory) && firstStoredDate && (
              <small role="status">
                {rangeExtendsPastHistory && <strong>Partial date range. </strong>}
                Stored transactions run from {firstStoredDate} through {lastStoredDate}.
                {" "}Totals use only the posted transactions available for this selection.
              </small>
            )}
            <StatsCards stats={stats} hasData={ready} />

            <CategoryBreakdown
              categories={categoryBreakdown}
              hasData={ready}
            />
            <GlassCard id="recurring">
              <div className="cardTitle"><h2>Recurring payments</h2><b>{money(stats.recurringTotal)}</b></div>
              {recurring.length ? recurring.map((row, index) => (
                <button type="button" className="entry entryButton" key={index} onClick={() => setActiveTransaction(row)}>
                  <span>{row.name}<small>{row.posted} · {row.account}</small></span>
                  <b>{money(row.amount)}</b>
                </button>
              )) : <p className="emptyNote">No recurring payments detected for this selection.</p>}
            </GlassCard>
            {deposits.length > 0 && <details className="salaryDetails">
              <summary>Salary deposits ({deposits.length})</summary>
              {deposits.map((row, index) => <button type="button" className="entry entryButton" key={index} onClick={() => setActiveTransaction(row)}>
                <span>{row.name}<small>{row.posted} · {row.account}</small></span><b>{money(-row.amount)}</b>
              </button>)}
            </details>}
            <GlassCard id="activity">
              <div className="cardTitle">
                <h2>Transaction history</h2>
                <small>{history.length} items</small>
              </div>
              <input
                aria-label="Search transactions"
                type="search"
                placeholder="Search merchant, account, or category"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {history.slice(0, visibleCount).map((t, i) => {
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
              {!history.length && (
                <p>
                  {hasActiveFilters
                    ? "No matching transactions."
                    : "No transactions to display."}
                </p>
              )}
              {history.length > visibleCount && (
                <button
                  type="button"
                  className="viewAllBtn"
                  onClick={() => setVisibleCount(count => count + 50)}
                >
                  Show more ({history.length - visibleCount} remaining)
                </button>
              )}
            </GlassCard>
          </section>
          <aside className="bankColumn">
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
