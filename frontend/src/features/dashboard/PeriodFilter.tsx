import type { DirectionFilter, PeriodMode, PeriodState } from "./analytics";
import { calendarDate } from "./analytics";

const DIRECTIONS: ReadonlyArray<readonly [DirectionFilter, string]> = [
  ["all", "All"],
  ["inflow", "Inflow"],
  ["outflow", "Outflow"],
  ["recurring", "Recurring"],
];

export default function PeriodFilter({
  period,
  direction,
  selectedAccount,
  hasActiveFilters,
  onPeriodChange,
  onDirectionChange,
  onReset,
}: {
  period: PeriodState;
  direction: DirectionFilter;
  selectedAccount: string | null;
  hasActiveFilters: boolean;
  onPeriodChange: (next: PeriodState) => void;
  onDirectionChange: (next: DirectionFilter) => void;
  onReset: () => void;
}) {
  function handleModeChange(mode: PeriodMode) {
    const value = mode === "week" || mode === "date" ? calendarDate(new Date()) : "";
    onPeriodChange({ mode, value: mode === "month" ? calendarDate(new Date()).slice(0, 7) : value, end: "" });

  }

  const dateLabel: Record<Exclude<PeriodMode, "all" | "sixYears">, string> = {
    month: "Month",
    week: "Week of (Mon–Sun)",
    date: "Specific date",
    range: "Start date",
  };

  return (
    <div className="filterBar glassCard" role="region" aria-label="Activity filters">
      <div className="filterGroup">
        <label className="filterField">
          <span>Window</span>
          <select
            value={period.mode}
            onChange={(e) => handleModeChange(e.target.value as PeriodMode)}
          >
            <option value="month">Monthly</option>
            <option value="all">All dates</option>
            <option value="sixYears">Last 6 years</option>
            <option value="week">Week</option>
            <option value="date">Specific date</option>
            <option value="range">Custom range</option>
          </select>
        </label>

        {period.mode !== "all" && period.mode !== "sixYears" && (
          <label className="filterField">
            <span>{dateLabel[period.mode]}</span>
            <input
              type={period.mode === "month" ? "month" : "date"}
              value={period.value}
              max={period.mode === "range" && period.end ? period.end : undefined}
              onChange={(e) =>
                onPeriodChange({ ...period, value: e.target.value })
              }
            />
          </label>
        )}

        {period.mode === "range" && (
          <label className="filterField">
            <span>End date</span>
            <input
              type="date"
              value={period.end}
              min={period.value || undefined}
              onChange={(e) =>
                onPeriodChange({ ...period, end: e.target.value })
              }
            />
          </label>
        )}
      </div>

      {period.mode === "range" && period.end && period.end < period.value && (
        <p role="alert">End date must be on or after the start date.</p>
      )}
      <div className="filterActions">
        <div className="toggle" role="group" aria-label="Transaction type filter">
          {DIRECTIONS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={direction === key}
              onClick={() => onDirectionChange(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {selectedAccount && (
          <span className="filterChip" title="Filtered by account">
            Account: {selectedAccount}
          </span>
        )}

        {hasActiveFilters && (
          <button
            type="button"
            className="filterReset"
            onClick={onReset}
          >
            Reset filters
          </button>
        )}
      </div>
    </div>
  );
}
