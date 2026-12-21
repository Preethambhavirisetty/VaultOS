import { motion } from "framer-motion";
import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { usePlaidLink } from "react-plaid-link";
import { Bar, BarChart, XAxis, ResponsiveContainer, Tooltip } from "recharts";
import type { components } from "../../lib/schema";
import { client } from "../../lib/client";
import { Palette } from "../../components/Palette";
import GlassCard from "../../components/GlassCard";
import { money, Amount } from "../../components/Amount";
import { ImportStatement } from "./ImportStatement";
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

export default function Dashboard({
  logout,
  signingOut,
  error: sessionError,
}: {
  logout: () => void;
  signingOut: boolean;
  error?: string;
}) {
  const [direction, setDirection] = useState("Expenses");
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);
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
  const data = query.data,
    loadError = query.error?.message;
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
  const { incoming, outgoing, spending, deposits } = summarize(
    data?.activity || [],
  );
  const ready = data?.connections.some((item) => item.synced_at);
  const card = data?.accounts.find(
    (a) => a.subtype === "credit card" && a.currency === "USD",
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
  const rows = data?.activity || [];
  const matches = rows.filter((row) =>
    row.name.toLowerCase().includes(search.toLowerCase()),
  );
  const dates = new Date(
    Number(month.slice(0, 4)),
    Number(month.slice(5)),
    0,
  ).getDate();
  const daily = Array<number>(dates).fill(0);
  for (const row of rows) {
    if (
      /^(TRANSFER_|LOAN_PAYMENTS_CREDIT_CARD_PAYMENT)/.test(row.category || "")
    )
      continue;
    const amount = Number(row.amount);
    if (
      (direction === "Expenses" && amount > 0) ||
      (direction === "Income" && amount < 0)
    )
      daily[Number(row.posted.slice(-2)) - 1] += Math.abs(amount);
  }

  const metrics: [string, number][] = [
    ["Money in", incoming],
    ["Money out", outgoing],
    ["Net cash flow", incoming - outgoing],
    ["Payroll deposits", deposits.reduce((sum, row) => sum - row.amount, 0)],
  ];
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
          <b>VaulyOS</b>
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
            <h1>Financial overview</h1>
            <div className="topCards">
              <GlassCard id="banks" className="bankHub">
                <h2>Bank connections</h2>
                <strong>{data?.accounts.length ?? "—"}</strong>
                <small>Linked accounts</small>
                <ImportStatement onSaved={() => query.refetch()} />
                {(data?.accounts || []).map((a, i) => (
                  <div className="accountLine" key={i}>
                    {a.name}
                  </div>
                ))}
                {data?.connections.map((c) => (
                  <div key={c.id}>
                    <small>
                      {c.issue ||
                        (c.synced_at
                          ? "Checked " + new Date(c.synced_at).toLocaleString()
                          : "Waiting for bank history")}
                    </small>
                    {c.needs_login && (
                      <button onClick={() => openLink(c.id)} disabled={busy}>
                        Renew access
                      </button>
                    )}
                  </div>
                ))}
                <button disabled={busy} onClick={() => openLink()}>
                  {busy ? "Connecting…" : "+ Connect bank"}
                </button>
              </GlassCard>
              <div className="statGrid">
                {metrics.map(([label, value], i) => (
                  <GlassCard key={label}>
                    <i aria-hidden="true">{["↙", "↗", "⇄", "◎"][i]}</i>
                    <h2>{label}</h2>
                    <Amount value={ready ? value : null} />
                  </GlassCard>
                ))}
              </div>
            </div>
            <GlassCard id="cashflow" className="flow">
              <div className="cardTitle">
                <h2>Cash flow analytics</h2>
                <div className="toggle">
                  {["Income", "Expenses"].map((d) => (
                    <button
                      key={d}
                      aria-pressed={d === direction}
                      onClick={() => setDirection(d)}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
              <strong>
                {ready
                  ? money(direction === "Income" ? incoming : outgoing)
                  : "—"}
              </strong>
              <motion.div
                key={direction + month}
                initial={{ clipPath: "inset(0 100% 0 0)" }}
                animate={{ clipPath: "inset(0 0% 0 0)" }}
              >
                <ResponsiveContainer width="100%" height={160}>
                  <BarChart
                    data={daily.map((value, i) => ({ day: i + 1, value }))}
                  >
                    <XAxis dataKey="day" />
                    <Tooltip
                      content={({ active, payload, label }) =>
                        active && payload?.length ? (
                          <div className="chartTip">
                            Day {label} · {money(Number(payload[0].value))}
                          </div>
                        ) : null
                      }
                    />
                    <Bar
                      dataKey="value"
                      fill="#8875cb"
                      animationDuration={450}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </motion.div>
            </GlassCard>
            <GlassCard>
              <h2>Spending breakdown</h2>
              {categories.map(([k], i) => (
                <div className="bucket" key={k}>
                  <span>{k}</span>
                  <b>{ready ? money(spending[i]) : "—"}</b>
                  <div className="track">
                    <i
                      style={{ width: fraction(spending[i], outgoing) + "%" }}
                    />
                  </div>
                </div>
              ))}
            </GlassCard>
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
                  <div className="entry" key={i}>
                    <span>
                      {t.name}
                      <small>
                        {t.posted}
                        {t.recurring ? " · Recurring" : ""}
                      </small>
                    </span>
                    <b>{money(-Number(t.amount))}</b>
                  </div>
                ))
              ) : (
                <p>No deposits to display.</p>
              )}
            </GlassCard>
            <GlassCard id="activity">
              <h2>Recent activity</h2>
              <input
                aria-label="Search transactions"
                type="search"
                placeholder="Search transactions"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {matches.slice(0, showAll ? undefined : 5).map((t, i) => (
                <div className="entry" key={i}>
                  <span>
                    {t.name}
                    <small>
                      {t.posted}
                      {t.recurring ? " · Recurring" : ""}
                    </small>
                  </span>
                  <b>{money(-Number(t.amount))}</b>
                </div>
              ))}
              {!matches.length && (
                <p>
                  {search
                    ? "No matching transactions."
                    : "No transactions to display."}
                </p>
              )}
              {matches.length > 5 && (
                <button onClick={() => setShowAll(!showAll)}>
                  {showAll ? "Show less" : "View all"}
                </button>
              )}
            </GlassCard>
          </aside>
        </div>
      </div>
    </main>
  );
}
