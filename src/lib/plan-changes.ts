/**
 * Changing a running plan (D921): the rules that need no database, kept here so they are tested on their own. A plan moves to another
 * plan or billing period of its own family at once, and Stripe prorates it: an upgrade charges the difference for the rest of the period
 * now, a downgrade leaves the unused part as a credit that the next renewal spends. Going down to a free plan is a cancellation at the
 * period's end.
 */

/**
 * The plans a subscriber may move to are the current plan's family (D914 categories): those sharing one of its own categories, or every
 * plan when it is in none. Only a plan's own categories count, not the ones above them, so two families under one parent stay apart.
 */
export function sameFamily(current: readonly string[], other: readonly string[]): boolean {
  return current.length === 0 ? other.length === 0 : other.some((id) => current.includes(id));
}

/**
 * The order a prorated invoice of a plan change becomes (Stripe's `subscription_update` invoice, paid at once): its lines' charges are the
 * new plan's price for the rest of the period, its credits the old plan's unused part. The order shows the charges as the price and the
 * credits as its discount, and its total is what was paid. Amounts in minor units, with VAT, as Stripe holds them.
 */
export function prorationOrder(lineAmounts: readonly number[], amountPaid: number): { grossMinor: number; discountMinor: number; totalMinor: number } {
  const charged = lineAmounts.filter((amount) => amount > 0).reduce((sum, amount) => sum + amount, 0);
  const gross = Math.max(charged, amountPaid);
  return { grossMinor: gross, discountMinor: gross - amountPaid, totalMinor: amountPaid };
}

/**
 * The credit a renewal spent from the customer's balance (a downgrade's unused part, D921): what the invoice came to less what was due,
 * when the balance held a credit. Zero for every other invoice.
 */
export function creditSpent(invoice: { total?: number | null; amount_due?: number | null; starting_balance?: number | null }): number {
  if ((invoice.starting_balance ?? 0) >= 0) return 0;
  const total = invoice.total ?? 0;
  return Math.max(0, total - (invoice.amount_due ?? total));
}

/** A credit spread over lines by their totals, the last taking what rounding leaves, never more than a line's own total. */
export function spreadCredit(credit: number, totals: readonly number[]): number[] {
  const sum = totals.reduce((a, b) => a + b, 0);
  if (credit <= 0 || sum <= 0) return totals.map(() => 0);
  const capped = Math.min(credit, sum);
  const parts = totals.map((total) => Math.floor((capped * total) / sum));
  let left = capped - parts.reduce((a, b) => a + b, 0);
  for (let i = parts.length - 1; i >= 0 && left > 0; i--) {
    const room = totals[i] - parts[i];
    const take = Math.min(room, left);
    parts[i] += take;
    left -= take;
  }
  return parts;
}
