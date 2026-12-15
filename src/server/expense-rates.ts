import "server-only";

import { addDays } from "@/lib/analytics-period";
import { ECB_CURRENCIES } from "@/lib/ecb-history";
import { convertPaid, crossRateOf, lastPublicationDay, RATE_DAYS_BACK, type CrossRate } from "@/lib/expense-currency";
import { minorUnitDigits } from "@/lib/money";

import { ratesNearDay, type EcbFetch } from "./ecb-fetch";
import { keepEcbRates, plainRate, storedRates, takeEcbSlot } from "./ecb-rates";
import type { ExpenseInput } from "./expenses";

/**
 * The rate an expense added by hand in another currency is converted at (D1009): the ECB reference rates the daily job keeps
 * (`commerce.ecb_reference_rates`, D161), of the day or the last day before it they were published (`crossRateOf()`). A publication day
 * the job has not kept (older than its ninety days, or a day it missed) is asked of the ECB once for each currency missing, within the
 * store's ECB allowance (`takeEcbSlot()`), and kept as the job keeps them: append-only, never replacing a stored day.
 */

export type ExpenseRateResult = { ok: true; rate: CrossRate } | { ok: false; problem: "currency" | "future" | "unavailable" | "limit" };

const published = (code: string) => code === "EUR" || ECB_CURRENCIES.has(code);

export async function expenseRate(
  storeId: string,
  paid: string,
  book: string,
  day: string,
  deps: { fetch?: EcbFetch; today: string; takeSlot?: () => Promise<boolean>; isPublished?: (code: string) => boolean },
): Promise<ExpenseRateResult> {
  const isPublished = deps.isPublished ?? published;
  if (paid === book || !isPublished(paid) || !isPublished(book)) return { ok: false, problem: "currency" };
  if (day > deps.today) return { ok: false, problem: "future" };
  const wanted = [paid, book].filter((c) => c !== "EUR");
  const from = addDays(day, -RATE_DAYS_BACK);
  const stored = await storedRates(wanted, from, day);
  const found = crossRateOf(stored, paid, book, day);
  // The day's own rate, or the last publication day's, is the one to use: an older one kept is taken only when that day's is not
  // published yet (today's, before about 16:00 CET) or cannot be had.
  const expected = lastPublicationDay(day);
  if (found && (found.rateOn >= expected || expected >= deps.today)) return { ok: true, rate: found };

  // Not kept: ask the ECB for the week up to the day, for each currency that has no rate on that day.
  const missing = wanted.filter((c) => !stored.some((r) => r.currency === c && r.date === expected));
  const fetched = [...stored];
  for (const code of missing) {
    if (!(await (deps.takeSlot ?? (() => takeEcbSlot(storeId)))())) return found ? { ok: true, rate: found } : { ok: false, problem: "limit" };
    const near = await ratesNearDay(code, from, deps.today, deps.fetch);
    const rows = (near?.rates ?? []).filter((r) => r.currency === code && r.date >= from && r.date <= deps.today).map((r) => ({ ...r, rate: plainRate(r.rate) }));
    await keepEcbRates(rows);
    fetched.push(...rows);
  }
  const late = crossRateOf(fetched, paid, book, day) ?? found;
  return late ? { ok: true, rate: late } : { ok: false, problem: "unavailable" };
}

/**
 * An expense as the form sent it, in the store's currency: one paid in it as it is, one paid in another converted at the day's rate
 * (`expenseRate()`, `convertPaid()`), keeping what was paid and the rate. A problem when there is no rate to convert at.
 */
export async function inStoreCurrency(
  storeId: string,
  input: ExpenseInput,
  paidIn: string,
  book: string,
  deps: { fetch?: EcbFetch; today: string; takeSlot?: () => Promise<boolean> },
): Promise<{ ok: true; input: ExpenseInput } | { ok: false; problem: "currency" | "future" | "unavailable" | "limit" }> {
  if (paidIn === book) return { ok: true, input: { ...input, paid: null } };
  const found = await expenseRate(storeId, paidIn, book, input.day, deps);
  if (!found.ok) return found;
  const { amountMinor, rate } = convertPaid(input.amountMinor, found.rate, { paid: minorUnitDigits(paidIn), book: minorUnitDigits(book) });
  if (amountMinor <= 0) return { ok: false, problem: "unavailable" };
  return { ok: true, input: { ...input, amountMinor, paid: { minor: input.amountMinor, currency: paidIn, rate, rateOn: found.rate.rateOn } } };
}
