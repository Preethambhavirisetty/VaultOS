import { useEffect } from "react";
import { money } from "../../components/Amount";
import MerchantIcon, { merchantName } from "./MerchantIcon";
import { formatCategoryLabel, type Transaction } from "./analytics";

export default function TransactionDetailModal({
  transaction,
  onClose,
}: {
  transaction: Transaction | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!transaction) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [transaction, onClose]);

  if (!transaction) return null;

  const isIncome = transaction.amount < 0;
  const signedAmount = -Number(transaction.amount);

  return (
    <div
      className="modalBackdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modalCard glassCard"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tx-detail-title"
      >
        <div className="modalHeader">
          <div className="modalTitleRow">
            <MerchantIcon transaction={transaction} />
            <div>
              <h2 id="tx-detail-title">{merchantName(transaction)}</h2>
              <small>{transaction.name}</small>
            </div>
          </div>
          <button
            type="button"
            className="modalClose"
            aria-label="Close transaction details"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div
          className={`modalAmount ${isIncome ? "inflowText" : "outflowText"}`}
        >
          {isIncome ? "+" : ""}
          {money(signedAmount)}
        </div>

        <dl className="modalMeta">
          <div>
            <dt>Posted date</dt>
            <dd>{transaction.posted}</dd>
          </div>
          <div>
            <dt>Account</dt>
            <dd>{transaction.account || "Imported account"}</dd>
          </div>
          <div>
            <dt>Category</dt>
            <dd>{formatCategoryLabel(transaction.category)}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>{transaction.pending ? "Pending" : "Posted"}</dd>
          </div>
          <div>
            <dt>Recurring</dt>
            <dd>{transaction.recurring ? "Monthly recurring" : "One-time"}</dd>
          </div>
          <div>
            <dt>Currency</dt>
            <dd>{transaction.currency}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
