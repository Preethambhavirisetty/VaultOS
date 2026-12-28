import GlassCard from "../../components/GlassCard";
import { Amount, money } from "../../components/Amount";
import type { DashboardStats } from "./analytics";

export default function StatsCards({
  stats,
  hasData,
}: {
  stats: DashboardStats;
  hasData: boolean;
}) {
  const cards: Array<{
    label: string;
    value: number;
    icon: string;
    tone: "inflow" | "outflow" | "net" | "neutral";
    meta: string;
  }> = [
    {
      label: "Salary received",
      value: stats.payroll,
      icon: "↙",
      tone: "inflow",
      meta: hasData
        ? `Other inflows ${money(stats.incoming - stats.payroll)}`
        : "Sync or import to view",
    },
    {
      label: "Total spending",
      value: stats.outgoing,
      icon: "↗",
      tone: "outflow",
      meta: hasData
        ? "Excludes internal transfers"
        : "Excludes internal transfers",
    },
    {
      label: "Net cash flow",
      value: stats.net,
      icon: "⇄",
      tone: stats.net >= 0 ? "inflow" : "outflow",
      meta:
        hasData && stats.savingsRate != null
          ? `${stats.savingsRate > 0 ? "+" : ""}${stats.savingsRate}% of inflow`
          : "Inflow minus outflow",
    },
  ];

  return (
    <div className="statGrid" aria-label="Financial summary metrics">
      {cards.map((card) => (
        <GlassCard key={card.label} className={`statCard statCard--${card.tone}`}>
          <div className="statHead">
            <i aria-hidden="true">{card.icon}</i>
            <h2>{card.label}</h2>
          </div>
          <Amount value={hasData ? card.value : null} />
          <small className="statMeta">{card.meta}</small>
        </GlassCard>
      ))}
    </div>
  );
}
