import { Select } from "@/components/admin/ui/field";
import { AdminLink } from "@/components/admin/ui/link";
import type { ExpensesMessages } from "@/lib/admin-messages/expenses.en";
import { periodQuery, periodStep } from "@/lib/expense-paths";
import { EXPENSE_CATEGORIES, NOT_EXPENSE, type ExpenseSort, type Period } from "@/lib/expenses";

/**
 * Expenses' small parts drawn on the server (D953): the period a page looks at with the one before and after and a switch between a month
 * and the year, and the category picker every form uses.
 */

/** A period as a person reads it: *December 2026*, or *2026*. */
export const periodLabel = (p: Period, locale: string): string =>
  p.month === null ? String(p.year) : new Date(Date.UTC(p.year, p.month - 1, 1)).toLocaleDateString(locale, { month: "long", year: "numeric", timeZone: "UTC" });

const pill = "inline-flex min-h-9 items-center rounded-pill px-3 text-sm";

/** The period with Previous and Next, and Month or Year (`yearOnly`: the budget's page, which is a year's). */
export function PeriodSwitch({ href, period, today, locale, words, yearOnly = false }: { href: string; period: Period; today: string; locale: string; words: ExpensesMessages["period"]; yearOnly?: boolean }) {
  const at = (p: Period) => `${href}?${periodQuery(p)}`;
  const thisMonth: Period = { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <AdminLink href={at(periodStep(period, -1))} className={`${pill} border border-edge bg-card hover:bg-sunken`} aria-label={words.previous}>
        <span aria-hidden="true">‹</span>
      </AdminLink>
      <span className="min-w-36 text-center text-body-strong text-ink first-letter:uppercase">{periodLabel(period, locale)}</span>
      <AdminLink href={at(periodStep(period, 1))} className={`${pill} border border-edge bg-card hover:bg-sunken`} aria-label={words.next}>
        <span aria-hidden="true">›</span>
      </AdminLink>
      {!yearOnly && (
        <span className="ml-2 inline-flex rounded-pill bg-sunken p-1">
          <AdminLink href={at(period.month === null ? (period.year === thisMonth.year ? thisMonth : { year: period.year, month: 1 }) : period)} aria-current={period.month !== null ? "page" : undefined} className={`${pill} min-h-8 aria-[current=page]:bg-card aria-[current=page]:font-medium`}>
            {words.month}
          </AdminLink>
          <AdminLink href={at({ year: period.year, month: null })} aria-current={period.month === null ? "page" : undefined} className={`${pill} min-h-8 aria-[current=page]:bg-card aria-[current=page]:font-medium`}>
            {words.year}
          </AdminLink>
        </span>
      )}
    </div>
  );
}

/** The category picker: every category, then no expense; `blank` asks for a choice first. */
export function CategorySelect({
  name = "category",
  value,
  words,
  blank,
  label,
  noExpense = true,
  className,
}: {
  name?: string;
  value?: ExpenseSort | null;
  words: Pick<ExpensesMessages, "categories" | "notExpense">;
  blank?: string;
  label: string;
  noExpense?: boolean;
  className?: string;
}) {
  return (
    <Select name={name} defaultValue={value ?? ""} required aria-label={label} className={className}>
      {blank && (
        <option value="" disabled>
          {blank}
        </option>
      )}
      {EXPENSE_CATEGORIES.map((c) => (
        <option key={c} value={c}>
          {words.categories[c]}
        </option>
      ))}
      {noExpense && <option value={NOT_EXPENSE}>{words.notExpense}</option>}
    </Select>
  );
}

/** The currency an expense was paid in (D1009): the store's first, as `currencyChoices()` orders them. */
export function CurrencySelect({ choices, value, label, className }: { choices: readonly string[]; value: string; label: string; className?: string }) {
  return (
    <Select name="currency" defaultValue={value} aria-label={label} className={className}>
      {choices.map((c) => (
        <option key={c} value={c}>
          {c}
        </option>
      ))}
    </Select>
  );
}

/** A category's name, or *Not an expense*. */
export const sortName = (sort: ExpenseSort, words: Pick<ExpensesMessages, "categories" | "notExpense">): string => (sort === NOT_EXPENSE ? words.notExpense : words.categories[sort]);
