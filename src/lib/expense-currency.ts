/**
 * An expense added by hand in another currency (D1009): the currencies the form offers, the ECB cross rate a day's amount is converted at,
 * and the conversion itself in BigInt (no floats). Also *Same as before*: the payees the owner has added by hand, so a bill that comes back
 * with another amount is one tap and an amount away. Pure; `src/server/expense-rates.ts` reads and fetches the rates.
 *
 * The rate of a day is the ECB's reference rate published that day, or the last one published before it (at most a week back): an expense
 * paid this morning is converted at yesterday's rate, as the ECB publishes about 16:00 CET. Both currencies' rates are taken from the same
 * ECB day. A bank converts at its own rate, so the amount is close to what left the bank, not always the same to the øre.
 */
import { addDays } from "./analytics-period";
import { ECB_CURRENCIES, isEcbPublicationDay, rateScaled, type EcbRate } from "./ecb-history";
import type { ExpenseSort, OwnExpense } from "./expenses";
import { OFFERABLE_CURRENCIES } from "./money";

/** Every currency an expense can be paid in: one the platform counts money in (`OFFERABLE_CURRENCIES`) that is the euro or has an ECB rate. */
export const PAID_CURRENCIES: readonly string[] = OFFERABLE_CURRENCIES.filter((c) => c === "EUR" || ECB_CURRENCIES.has(c)).sort();

const COMMON = ["EUR", "USD", "GBP", "SEK", "DKK", "NOK"];

/** Whether an expense can be paid in a currency (the store's own is always fine, whether the ECB publishes it or not). */
export function isPaidCurrency(code: unknown, book: string): code is string {
  return typeof code === "string" && (code === book || PAID_CURRENCIES.includes(code));
}

/** The form's choices: the store's currency first, then those used before (newest first), then the common ones, then the rest A to Z. */
export function currencyChoices(book: string, usedBefore: readonly string[] = []): string[] {
  const out: string[] = [];
  const add = (code: string) => {
    if (!out.includes(code) && (code === book || PAID_CURRENCIES.includes(code))) out.push(code);
  };
  add(book);
  for (const code of usedBefore) add(code);
  for (const code of COMMON) add(code);
  for (const code of PAID_CURRENCIES) add(code);
  return out;
}

/** How far back a day's rate may come from: the ECB publishes every working day, so a week covers any holiday. */
export const RATE_DAYS_BACK = 7;

/** The last day on or before `day` the ECB normally publishes: the rate a day's expense should have, once published. */
export function lastPublicationDay(day: string): string {
  let d = day;
  for (let i = 0; i < 10 && !isEcbPublicationDay(d); i += 1) d = addDays(d, -1);
  return d;
}

/** The two ECB rates a conversion rests on (units per 1 EUR; the euro's own is "1") and the ECB day they are of. */
export type CrossRate = { rateOn: string; paidPerEur: string; bookPerEur: string };

/**
 * The rate a day's expense is converted at: the latest ECB day on or before `day`, at most `RATE_DAYS_BACK` days earlier, that has a rate
 * for both currencies (the euro needs none). Null when the rates are not there.
 */
export function crossRateOf(rates: readonly EcbRate[], paid: string, book: string, day: string): CrossRate | null {
  const earliest = addDays(day, -RATE_DAYS_BACK);
  const byDay = new Map<string, Map<string, string>>();
  for (const r of rates) {
    if (r.date > day || r.date < earliest || (r.currency !== paid && r.currency !== book)) continue;
    const of = byDay.get(r.date) ?? new Map<string, string>();
    of.set(r.currency, r.rate);
    byDay.set(r.date, of);
  }
  // With both currencies the euro there are no rates to read, and nothing to convert.
  if (paid === "EUR" && book === "EUR") return null;
  for (const date of [...byDay.keys()].sort().reverse()) {
    const of = byDay.get(date)!;
    const paidPerEur = paid === "EUR" ? "1" : of.get(paid);
    const bookPerEur = book === "EUR" ? "1" : of.get(book);
    if (paidPerEur && bookPerEur) return { rateOn: date, paidPerEur, bookPerEur };
  }
  return null;
}

const TEN = BigInt(10);
const scaled = (rate: string): bigint => (rate === "1" ? BigInt(1_000_000) : rateScaled(rate));
/** Half up, for a positive fraction. */
const roundDiv = (n: bigint, d: bigint): bigint => (n * BigInt(2) + d) / (BigInt(2) * d);

/** Decimal digits the stored cross rate keeps (`expenses.paid_rate` is numeric(24, 10)). */
export const RATE_DECIMALS = 10;

/**
 * What was paid in the store's currency, in its minor units, and the cross rate as text (store currency per unit paid, to ten decimals,
 * trailing zeros dropped). `paidMinor` is in the paid currency's minor units; the digits of each currency are given (`minorUnitDigits`).
 * One rounding, half up, at the end.
 */
export function convertPaid(
  paidMinor: number,
  rate: CrossRate,
  digits: { paid: number; book: number },
): { amountMinor: number; rate: string } {
  if (!Number.isSafeInteger(paidMinor) || paidMinor <= 0) throw new RangeError("An amount paid is a whole number above nought");
  const p = scaled(rate.paidPerEur);
  const b = scaled(rate.bookPerEur);
  const amount = roundDiv(BigInt(paidMinor) * b * TEN ** BigInt(digits.book), p * TEN ** BigInt(digits.paid));
  const cross = roundDiv(b * TEN ** BigInt(RATE_DECIMALS), p);
  const whole = cross / TEN ** BigInt(RATE_DECIMALS);
  const fraction = (cross % TEN ** BigInt(RATE_DECIMALS)).toString().padStart(RATE_DECIMALS, "0").replace(/0+$/, "");
  return { amountMinor: Number(amount), rate: fraction ? `${whole}.${fraction}` : String(whole) };
}

/** A cross rate for people ("10.6543"): at most four decimals, or six for a small one. For showing only; nothing is counted with it. */
export function rateText(rate: string, locale: string): string {
  const n = Number(rate);
  return n.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: n < 1 ? 6 : 4 });
}

/** One payee the owner has added by hand before, as *Same as before* offers it: the last one's category, currency and amount. */
export type QuickPayee = { payee: string; category: ExpenseSort; currency: string; lastMinor: number; lastDay: string; times: number };

/** How many payees *Same as before* shows at most. */
export const QUICK_PAYEES = 8;

/**
 * The payees of the expenses added by hand (never the bank's), most often first, then the latest: the same payee in other letter case
 * is one, spelled as last time. Each carries what was paid last time, in the currency it was paid in.
 */
export function quickPayees(own: readonly OwnExpense[], limit = QUICK_PAYEES): QuickPayee[] {
  const byPayee = new Map<string, QuickPayee>();
  for (const e of own) {
    if (e.bankLineId !== null || e.category === "not_expense") continue;
    const key = e.payee.trim().toLocaleLowerCase();
    if (key === "") continue;
    const seen = byPayee.get(key);
    const mine: QuickPayee = {
      payee: e.payee.trim(),
      category: e.category,
      currency: e.paid?.currency ?? e.currency,
      lastMinor: e.paid?.minor ?? e.amountMinor,
      lastDay: e.day,
      times: (seen?.times ?? 0) + 1,
    };
    byPayee.set(key, !seen || e.day >= seen.lastDay ? mine : { ...seen, times: mine.times });
  }
  return [...byPayee.values()]
    .sort((a, b) => b.times - a.times || b.lastDay.localeCompare(a.lastDay) || a.payee.localeCompare(b.payee))
    .slice(0, limit);
}

/** The currencies of the expenses added by hand, newest first, each once: the form offers them right after the store's own. */
export function currenciesUsed(own: readonly OwnExpense[]): string[] {
  return [...own]
    .filter((e) => e.bankLineId === null)
    .sort((a, b) => b.day.localeCompare(a.day))
    .map((e) => e.paid?.currency ?? e.currency)
    .filter((c, i, all) => all.indexOf(c) === i);
}
