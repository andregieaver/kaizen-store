import { fillWords } from "./admin-fill";
import type { LockKind } from "./content-lock";
import { formatMoney } from "./money";

/**
 * What a locked page brought in over the last 30 days (D988): its key, the readers who opened it by signing in at its gate (`page_unlocks`),
 * and for a paid page its pass's paid orders not refunded in full and what they came to with VAT, in the store's main currency (null where a
 * currency sold in has no rate to it, or nothing was sold). Read by `lockResults()`.
 */
export type LockResult = { kind: LockKind; opened: number; sold: number; earned: { minor: number; currency: string } | null };

/** The words of a lock's line in the admin (`website.list.lock`). */
export type LockLineWords = Record<LockKind, string> & { opened: string; sold: string; soldFor: string };

/** What a locked page brought in: a paid page what it sold (and for how much), another how many readers opened it. "12 sold for 588 kr in 30 days". */
export function lockFacts(result: LockResult, words: LockLineWords, locale: string): string {
  const n = (count: number) => count.toLocaleString(locale);
  if (result.kind !== "pass") return fillWords(words.opened, { n: n(result.opened) });
  return result.earned && result.sold > 0
    ? fillWords(words.soldFor, { n: n(result.sold), amount: formatMoney(result.earned.minor, result.earned.currency, locale) })
    : fillWords(words.sold, { n: n(result.sold) });
}

/** A locked page's line in the Pages and Articles lists: its key, then what it brought in. "Pay to read · 12 sold for 588 kr in 30 days". */
export const lockLine = (result: LockResult, words: LockLineWords, locale: string): string => `${words[result.kind]} · ${lockFacts(result, words, locale)}`;
