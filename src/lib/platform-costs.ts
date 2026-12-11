import type { Months } from "./expenses";
import type { SalesMonth } from "./platform-sales";

/**
 * Kaizena Flow's sales against its costs (D954, the step D953 named for the platform): each month of the year so far, what Kaizena Flow
 * sold (live, VAT included, less what credit notes gave back, the cash it brought) in the currency of the business whose books hold its
 * money (D508), what that business's Expenses counted as spent, and what was left; and the year's totals. Sales in another currency are
 * left out, never converted. Pure; arithmetic in minor units.
 */

export type CostMonth = { month: string; soldMinor: number; spentMinor: number; leftMinor: number };

export function salesAgainstCosts(
  sales: readonly SalesMonth[],
  spent: Months,
  currency: string,
  year: number,
  today: string,
): { months: CostMonth[]; total: Omit<CostMonth, "month"> } {
  const thisYear = Number(today.slice(0, 4));
  const last = year < thisYear ? 12 : year > thisYear ? 0 : Number(today.slice(5, 7));
  const months: CostMonth[] = [];
  for (let m = 1; m <= last; m++) {
    const month = `${year}-${String(m).padStart(2, "0")}`;
    const soldMinor = sales.filter((s) => s.month === month && s.currency === currency).reduce((sum, s) => sum + s.total - s.credited, 0);
    const spentMinor = spent[m - 1] ?? 0;
    months.push({ month, soldMinor, spentMinor, leftMinor: soldMinor - spentMinor });
  }
  const soldMinor = months.reduce((sum, m) => sum + m.soldMinor, 0);
  const spentMinor = months.reduce((sum, m) => sum + m.spentMinor, 0);
  return { months, total: { soldMinor, spentMinor, leftMinor: soldMinor - spentMinor } };
}
