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
  const visible = categories.filter(cat => cat.spent > 0);

  return (
    <GlassCard id="spending" className="categoryCard">
      <div className="cardTitle">
        <h2>Where your money went</h2>
        <small>
          By spending category
        </small>
      </div>

      {!hasData || visible.length === 0 ? (
        <p className="emptyNote">No spending in this window.</p>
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
