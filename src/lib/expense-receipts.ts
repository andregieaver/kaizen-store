import { inboxMatches, type InboxDocument } from "./books-inbox";
import { payeeOf, type BankOut } from "./expenses";
import type { Chargeable } from "./recurring-costs";

/**
 * Receipts in Expenses (D957): the documents waiting in the books' inbox (D504), sent by mail to the store's books address or fetched from
 * a vendor, each shown where it belongs. Pure: a receipt added as an expense of its own is that expense's; else it is the bank payment
 * `inboxMatches()` gives it (who sent it and what it says against the payment's words or its regular expense's, within `INBOX_DAYS`, the
 * nearest day first: amounts are never compared, so a vendor's invoice in dollars finds a payment in kroner); the rest wait for their payment.
 */

/** A document of the inbox as Expenses reads it. */
export type Receipt = InboxDocument & {
  source: "email" | "vercel";
  /** A fetched invoice's number, total and currency as its vendor states them; null for a mailed one. */
  number: string | null;
  amountMinor: number | null;
  currency: string | null;
  /** The expense added from it, where one was. */
  expenseId: string | null;
};

/** A receipt on its payment: the bank line, its day, what left the bank and who it was paid to. */
export type PlacedReceipt = { receipt: Receipt; lineId: string; day: string; amountMinor: number; payee: string };

export type ReceiptPlaces = {
  /** Receipts by the bank line they are on. */
  byLine: Map<string, Receipt>;
  /** Receipts by the own expense added from them. */
  byExpense: Map<string, Receipt>;
  /** Receipts on bank payments, the newest payment first. */
  onPayments: PlacedReceipt[];
  /** Receipts no payment has yet, the newest first. */
  waiting: Receipt[];
};

/**
 * Where each receipt belongs. `lines` are the bank's payments out around the receipts' days; `tiedLines` the bank lines of own expenses that
 * carry a receipt already (an expense added from a receipt, then tied to its payment), which no other receipt takes.
 */
export function placeReceipts(receipts: readonly Receipt[], lines: readonly BankOut[], regulars: readonly Chargeable[], tiedLines: ReadonlySet<string> = new Set()): ReceiptPlaces {
  const byExpense = new Map<string, Receipt>();
  const loose: Receipt[] = [];
  for (const r of receipts) {
    if (r.expenseId) byExpense.set(r.expenseId, r);
    else loose.push(r);
  }
  const open = lines.filter((l) => l.amountMinor < 0 && !tiedLines.has(l.id));
  const matched = inboxMatches(loose, open, regulars);
  const byId = new Map(loose.map((r) => [r.id, r]));
  const byLine = new Map<string, Receipt>();
  const onPayments: PlacedReceipt[] = [];
  for (const line of open) {
    const docId = matched.get(line.id);
    const receipt = docId ? byId.get(docId) : undefined;
    if (!receipt) continue;
    byLine.set(line.id, receipt);
    onPayments.push({ receipt, lineId: line.id, day: line.day, amountMinor: -line.amountMinor, payee: payeeOf(line) });
  }
  onPayments.sort((a, b) => b.day.localeCompare(a.day) || a.lineId.localeCompare(b.lineId));
  const placed = new Set([...byLine.values()].map((r) => r.id));
  const waiting = loose.filter((r) => !placed.has(r.id)).sort((a, b) => b.receivedOn.localeCompare(a.receivedOn) || a.id.localeCompare(b.id));
  return { byLine, byExpense, onPayments, waiting };
}

/** What a receipt is called on a page: its subject, else its file's name; a fetched invoice by its vendor and number. */
export function receiptTitle(r: Pick<Receipt, "subject" | "fileName">): string {
  return r.subject?.trim() || r.fileName;
}

/** The payee an expense added from a receipt is given: a fetched invoice's vendor, else the sender's name (or address) as it came. */
export function receiptPayee(r: Pick<Receipt, "source" | "from">): string {
  if (r.source === "vercel") return "Vercel";
  const named = /^\s*"?([^"<]+?)"?\s*<[^>]+>\s*$/.exec(r.from)?.[1]?.trim();
  return (named || r.from.trim()).slice(0, 80) || "?";
}
