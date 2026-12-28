import { useState } from "react";
import { motion } from "framer-motion";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import GlassCard from "../../components/GlassCard";
import { money } from "../../components/Amount";
import type {
  CategorySummary,
  MerchantSummary,
  WeeklyBucket,
} from "./analytics";

const PIE_COLORS = [
  "#6857ef",
  "#4bb59a",
  "#f09d51",
  "#4ea8de",
  "#e06d94",
  "#d4b84a",
  "#94a0b8",
];

function ExpenseDonut({
  slices,
  totalSpent,
  group,
}: {
  slices: Array<{ name: string; amount: number }>;
  totalSpent: number;
  group: "Categories" | "Merchants";
}) {
  if (!totalSpent || slices.length === 0) {
    return <p className="emptyNote">No spending in this window.</p>;
  }

  const remainder = slices.length > PIE_COLORS.length ? slices.slice(6) : [];
  const topSlices = remainder.length
    ? [
        ...slices.slice(0, 6),
        {
          name: group === "Categories" ? "Other categories" : "Other merchants",
          amount: remainder.reduce((sum, item) => sum + item.amount, 0),
        },
      ]
    : slices;

  let cursor = 0;
  const stops = topSlices.map((slice, index) => {
    const start = cursor;
    cursor += (slice.amount / totalSpent) * 100;
    return `${PIE_COLORS[index % PIE_COLORS.length]} ${start}% ${cursor}%`;
  });

  return (
    <figure
      className="expenseFigure"
      aria-label={`Spending by ${group.toLowerCase()}`}
    >
      <div
        className="expensePie"
        aria-hidden="true"
        style={{ background: `conic-gradient(${stops.join(",")})` }}
      />
      <figcaption className="expenseLegend">
        <ul>
          {topSlices.map((slice, index) => (
            <li key={slice.name}>
              <i
                aria-hidden="true"
                style={{ background: PIE_COLORS[index % PIE_COLORS.length] }}
              />
              <span className="legendName">{slice.name}</span>
              <b>{money(slice.amount)}</b>
              <small>{((100 * slice.amount) / totalSpent).toFixed(1)}%</small>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}

export default function FlowInsights({
  month,
  direction,
  onDirectionChange,
  hasData,
  incoming,
  outgoing,
  dailyData,
  weeklyBuckets,
  categories,
  merchants,
}: {
  month: string;
  direction: "Income" | "Expenses";
  onDirectionChange: (next: "Income" | "Expenses") => void;
  hasData: boolean;
  incoming: number;
  outgoing: number;
  dailyData: Array<{ day: number; value: number }>;
  weeklyBuckets: WeeklyBucket[];
  categories: CategorySummary[];
  merchants: MerchantSummary[];
}) {
  const [group, setGroup] = useState<"Categories" | "Merchants">("Categories");

  const pieSlices =
    group === "Categories"
      ? categories
          .filter((c) => c.spent > 0)
          .map((c) => ({ name: c.name, amount: c.spent }))
      : merchants.map((m) => ({ name: m.name, amount: m.amount }));

  const peakWeek = weeklyBuckets.reduce(
    (max, bucket) => Math.max(max, bucket.inflow, bucket.outflow),
    1,
  );

  return (
    <div className="flowStack">
      <GlassCard id="cashflow" className="flow">
        <div className="cardTitle">
          <div>
            <h2>Cash flow analytics</h2>
            <small>Daily posted {direction.toLowerCase()} ({month})</small>
          </div>
          <div className="toggle">
            {(["Income", "Expenses"] as const).map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={d === direction}
                onClick={() => onDirectionChange(d)}
              >
                {d}
              </button>
            ))}
          </div>
        </div>
        <strong>
          {hasData
            ? money(direction === "Income" ? incoming : outgoing)
            : "—"}
        </strong>
        <motion.div
          key={direction + month}
          initial={{ clipPath: "inset(0 100% 0 0)" }}
          animate={{ clipPath: "inset(0 0% 0 0)" }}
        >
          <ResponsiveContainer width="100%" height={170}>
            <BarChart data={dailyData}>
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
                fill={direction === "Income" ? "#3fa78c" : "#7c6ad6"}
                radius={[4, 4, 0, 0]}
                animationDuration={450}
              />
            </BarChart>
          </ResponsiveContainer>
        </motion.div>

        <div className="weeklyPulse" aria-label="Weekly inflow versus outflow">
          {weeklyBuckets.map((bucket) => (
            <div className="weekCol" key={bucket.label}>
              <div className="weekBars">
                <i
                  className="weekBar weekBar--in"
                  title={`Inflow: ${money(bucket.inflow)}`}
                  style={{ height: `${Math.max(3, (46 * bucket.inflow) / peakWeek)}px` }}
                />
                <i
                  className="weekBar weekBar--out"
                  title={`Outflow: ${money(bucket.outflow)}`}
                  style={{ height: `${Math.max(3, (46 * bucket.outflow) / peakWeek)}px` }}
                />
              </div>
              <small>Days {bucket.label}</small>
            </div>
          ))}
        </div>
      </GlassCard>

      <GlassCard className="expenseMixCard">
        <div className="cardTitle">
          <div>
            <h2>Expense mix</h2>
            <small>{hasData ? money(outgoing) : "—"} total outflows</small>
          </div>
          <div className="toggle">
            {(["Categories", "Merchants"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                aria-pressed={group === tab}
                onClick={() => setGroup(tab)}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
        <ExpenseDonut
          slices={pieSlices}
          totalSpent={outgoing}
          group={group}
        />
      </GlassCard>
    </div>
  );
}
