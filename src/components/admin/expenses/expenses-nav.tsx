"use client";

import { usePathname, useRouter } from "next/navigation";

import { Select } from "@/components/admin/ui/field";
import { AdminLink } from "@/components/admin/ui/link";
import { EXPENSE_SECTIONS, EXPENSES_ROOT, expenseSectionOf, expensesBase, storeOfExpensesPath, type ExpenseSectionKey } from "@/lib/expense-paths";

/**
 * Expenses' sub-navigation (D953): on one store's screens its sections (the overview, the payments to sort with how many wait, the list,
 * the budget, the regular expenses and the receipts), the store's name, a way back to every store and a switch to another store's. Its words come
 * from the server (`expenses` is a server area).
 */

export type ExpensesNavStore = { slug: string; name: string };
export type ExpensesNavWords = Record<ExpenseSectionKey, string> & { allStores: string; store: string };

const linkClass =
  "flex min-h-11 items-center gap-2 border-b-2 border-transparent px-3 text-sm text-muted hover:text-ink aria-[current=page]:border-brand aria-[current=page]:font-medium aria-[current=page]:text-ink";

export function ExpensesNav({ stores, words, toSort }: { stores: ExpensesNavStore[]; words: ExpensesNavWords; toSort: Record<string, number> }) {
  const pathname = usePathname();
  const router = useRouter();
  const inStore = storeOfExpensesPath(pathname);
  if (!inStore) return null;
  const base = expensesBase(inStore.slug);
  const current = expenseSectionOf(inStore.rest);
  const store = stores.find((s) => s.slug === inStore.slug);
  const waiting = toSort[inStore.slug] ?? 0;
  return (
    <div className="mb-4 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {stores.length > 1 && (
          <>
            <AdminLink href={EXPENSES_ROOT} className="underline">
              {words.allStores}
            </AdminLink>
            <span aria-hidden="true" className="text-muted">
              /
            </span>
          </>
        )}
        <span className="font-medium">{store?.name ?? inStore.slug}</span>
        {stores.length > 1 && (
          <label className="ml-auto flex items-center gap-2 text-muted">
            <span>{words.store}</span>
            <Select
              dense
              value={inStore.slug}
              onChange={(event) => router.push(`${expensesBase(event.target.value)}${EXPENSE_SECTIONS.find((s) => s.key === current)?.path ?? ""}`)}
              className="text-ink"
            >
              {stores.map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.name}
                </option>
              ))}
            </Select>
          </label>
        )}
      </div>
      <nav aria-label={words.overview} className="flex flex-wrap border-b border-line">
        {EXPENSE_SECTIONS.map((section) => (
          <AdminLink key={section.key} href={`${base}${section.path}`} aria-current={current === section.key ? "page" : undefined} className={linkClass}>
            {words[section.key]}
            {section.key === "sort" && waiting > 0 && (
              <span className="rounded-pill bg-brand-soft px-2 text-xs font-medium text-brand-text tabular-nums">{waiting}</span>
            )}
          </AdminLink>
        ))}
      </nav>
    </div>
  );
}
