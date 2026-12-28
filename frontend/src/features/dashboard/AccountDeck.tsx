import GlassCard from "../../components/GlassCard";
import { money } from "../../components/Amount";
import { ImportStatement } from "./ImportStatement";
import type { Account, Connection, ManualAccount } from "./analytics";

function formatAccountType(subtype: string | null | undefined): string {
  if (!subtype) return "Account";
  return subtype
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function CardFace({ name, detail, balance }: {
  name: string;
  detail: string;
  balance: string;
}) {
  return (
    <>
      <span className="walletDetail">{detail}</span>
      <span className="walletChip" aria-hidden="true" />
      <span className="walletName">{name}</span>
      <span className="walletBalance"><span>Balance</span>{balance}</span>
    </>
  );
}

export default function AccountDeck({
  accounts,
  manual,
  connections,
  selectedAccount,
  busy,
  onSelectAccount,
  onConnectBank,
  onRenewConnection,
  onStatementImported,
}: {
  accounts: Account[];
  manual: ManualAccount[];
  connections: Connection[];
  selectedAccount: string | null;
  busy: boolean;
  onSelectAccount: (name: string | null) => void;
  onConnectBank: () => void;
  onRenewConnection: (id: string) => void;
  onStatementImported: () => void;
}) {
  const totalCount = accounts.length + manual.length;

  return (
    <GlassCard id="banks" className="bankHub">
      <div className="cardTitle">
        <div>
          <h2>Bank connections</h2>
          <small>
            {totalCount} {totalCount === 1 ? "account" : "accounts"} tracked
          </small>
        </div>
      </div>

      {totalCount > 0 && (
        <div className="accountDeck" role="group" aria-label="Filter by account">
          <button
            type="button"
            className="deckPill"
            aria-pressed={selectedAccount === null}
            onClick={() => onSelectAccount(null)}
          >
            All accounts
          </button>
          {accounts.map((account, idx) => {
            const key = account.account_key ?? account.name;
            const active = selectedAccount === key;
            return (
              <button
                key={`${account.name}-${idx}`}
                type="button"
                className="accountSheet"
                aria-pressed={active}
                onClick={() =>
                  onSelectAccount(active ? null : key)
                }
              >
                <CardFace name={account.name} detail={formatAccountType(account.subtype)}
                  balance={account.balance != null ? money(account.balance) : "—"} />
              </button>
            );
          })}
        </div>
      )}

      {manual.length > 0 && (
        <div className="manualList" aria-label="Manual accounts">
          <small className="manualHeading">Manual accounts</small>
          {manual.map((item, idx) => (
            <button type="button" className="accountSheet" key={`${item.nickname}-${idx}`}
              aria-pressed={selectedAccount === JSON.stringify([item.bank, item.nickname, item.kind])}
              onClick={() => onSelectAccount(JSON.stringify([item.bank, item.nickname, item.kind]))}>
              <CardFace name={item.nickname} detail={`${item.bank} · ${item.kind}`}
                balance={money(item.balance)} />
            </button>
          ))}
        </div>
      )}

      <ImportStatement onSaved={onStatementImported} />

      {connections.length > 0 && (
        <div className="connectionList">
          {connections.map((c) => (
            <div key={c.id} className="connectionStatus">
              <small>
                {c.issue ||
                  (c.synced_at
                    ? "Synced " + new Date(c.synced_at).toLocaleString()
                    : "Waiting for bank history")}
              </small>
              {c.needs_login && (
                <button
                  type="button"
                  onClick={() => onRenewConnection(c.id)}
                  disabled={busy}
                >
                  Renew access
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <button type="button" disabled={busy} onClick={onConnectBank}>
        {busy ? "Connecting…" : "+ Connect bank"}
      </button>
    </GlassCard>
  );
}
