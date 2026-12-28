import { useState } from "react";
import type { components } from "../../lib/schema";
import merchantDomainsRaw from "./merchantDomains.json";

type Transaction = components["schemas"]["Transaction"];

const merchantDomains: Record<string, string> = merchantDomainsRaw;

const merchantAliases: ReadonlyArray<readonly [string, RegExp]> = [
  ["netflix", /\bnetflix\b/i],
  ["walmart", /\b(wal[ -]?mart|wm supercenter)\b/i],
  ["amazon", /\b(amazon|amzn(?:mktp)?)\b/i],
  ["costco", /\bcostco\b/i],
  ["spotify", /\bspotify\b/i],
  ["uber", /\buber(?:eats)?\b/i],
  ["doordash", /\bdoordash\b/i],
  ["starbucks", /\bstarbucks\b/i],
  ["target", /\btarget\b/i],
  ["apple", /\bapple(?:\.com\/bill| store| music| tv)\b/i],
  ["paypal", /\bpaypal\b/i],
];

function identify(transaction: Pick<Transaction, "name" | "category">) {
  const label = transaction.name || transaction.category || "";
  const match = merchantAliases.find(([, pattern]) => pattern.test(label));
  const words =
    " " +
    label
      .toLowerCase()
      .replace(/disney\+/g, "disney plus")
      .replace(/[^a-z0-9]+/g, " ")
      .trim() +
    " ";
  const known = Object.keys(merchantDomains).find((name) =>
    words.includes(` ${name} `),
  );
  return { match, known };
}

function titleCase(value: string): string {
  return value.replace(/\b\w/g, (char) => char.toUpperCase());
}

export function merchantName(
  transaction: Pick<Transaction, "name" | "category">,
): string {
  const { match, known } = identify(transaction);
  if (match) return titleCase(match[0]);
  if (known) return titleCase(known);
  const trimmed = transaction.name.trim();
  return trimmed || "Unidentified merchant";
}

function FallbackIcon({
  isIncome,
  category,
}: {
  isIncome: boolean;
  category: string;
}) {
  if (isIncome) {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="2" y="6" width="20" height="12" rx="2" />
        <circle cx="12" cy="12" r="2.5" />
        <path d="M6 12h.01M18 12h.01" />
      </svg>
    );
  }
  if (/food|dining|restaurant|coffee/i.test(category)) {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
        <path d="M7 2v20" />
        <path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />
      </svg>
    );
  }
  if (/shopping|merchandise|grocer|general_merchandise/i.test(category)) {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
        <path d="M3 6h18" />
        <path d="M16 10a4 4 0 0 1-8 0" />
      </svg>
    );
  }
  if (/entertainment|subscription|media/i.test(category)) {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect width="18" height="18" x="3" y="3" rx="2" />
        <path d="M7 3v18M17 3v18M3 12h18M3 7.5h4M3 16.5h4M17 7.5h4M17 16.5h4" />
      </svg>
    );
  }
  if (/transport|travel|gas|fuel/i.test(category)) {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2" />
        <circle cx="7" cy="17" r="2" />
        <circle cx="17" cy="17" r="2" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
      <path d="M8 7h8M8 11h8M8 15h5" />
    </svg>
  );
}

export default function MerchantIcon({
  transaction,
}: {
  transaction: Pick<Transaction, "name" | "category" | "amount">;
}) {
  const [failed, setFailed] = useState<string[]>([]);
  const { match, known } = identify(transaction);
  const aliasKey = match?.[0];
  const domain =
    (known ? merchantDomains[known] : undefined) ||
    (aliasKey ? merchantDomains[aliasKey] : undefined);
  const source =
    domain && !failed.includes(domain)
      ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`
      : null;
  const isIncome = transaction.amount < 0;

  return (
    <span className={`merchantTile ${isIncome ? "merchantTile--inflow" : ""}`}>
      {source ? (
        <img
          src={source}
          alt={merchantName(transaction)}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed((prev) => [...prev, domain!])}
        />
      ) : (
        <FallbackIcon isIncome={isIncome} category={transaction.category || ""} />
      )}
    </span>
  );
}
