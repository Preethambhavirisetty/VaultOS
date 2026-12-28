import GlassCard from "../../components/GlassCard";
import { money } from "../../components/Amount";
import type { CategorySummary } from "./analytics";

export default function CategoryBreakdown({
  categories,
  hasData,
}: {
  categories: CategorySummary[];
  hasData: boolean;
}) {
  const visible = categories.slice(0, 8);

  return (
    <GlassCard className="categoryCard">
      <div className="cardTitle">
        <h2>Category breakdown</h2>
        <small>
          {categories.length > 0
            ? `${categories.length} active categor${categories.length === 1 ? "y" : "ies"}`
            : "Excludes internal transfers"}
        </small>
      </div>

      {!hasData || visible.length === 0 ? (
        <p className="emptyNote">No categorized activity in this window.</p>
      ) : (
        <div className="categoryGrid">
          {visible.map((cat) => (
            <div className="bucket" key={cat.key}>
              <div className="bucketLabel">
                <span>{cat.name}</span>
                <small>
                  {cat.count} {cat.count === 1 ? "item" : "items"}
                  {cat.spent > 0 ? ` · ${cat.share.toFixed(1)}%` : ""}
                </small>
              </div>
              <div className="bucketAmounts">
                {cat.spent > 0 && <b>{money(cat.spent)}</b>}
                {cat.income > 0 && (
                  <small className="inflowText">+{money(cat.income)}</small>
                )}
              </div>
              <div className="track">
                <i style={{ width: `${Math.min(100, cat.share)}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </GlassCard>
  );
}
