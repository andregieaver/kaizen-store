import { DataTable } from "@/components/admin/analytics/data-table";
import { ButtonLink, Card } from "@/components/admin/ui";
import { fillWords } from "@/lib/admin-fill";
import type { ExpensesMessages } from "@/lib/admin-messages/expenses.en";
import type { CategoryLeft, LeftLine } from "@/lib/budget-left";

import { sortName } from "./parts";

/**
 * *Left of the budget* in Expenses (D1011): for the period shown, each budgeted category's budget, what was spent and what is left, its
 * budget items under it and what it spent outside them (*Other*); then the period's total and, for a month, what is left of the year.
 * Drawn on the server from `budgetLeft()`; nothing here counts.
 */

type Row = { key: string; level: "category" | "item" | "other"; name: string; budgetMinor: number | null; spentMinor: number; leftMinor: number | null };

export function BudgetLeftCard({
  categories,
  total,
  year,
  money,
  words,
  budgetHref,
}: {
  categories: readonly CategoryLeft[];
  total: LeftLine;
  /** The year's whole budget against what was spent in it, when the period is a month. */
  year: LeftLine | null;
  money: (minor: number) => string;
  words: Pick<ExpensesMessages, "categories" | "notExpense" | "list">;
  budgetHref: string;
}) {
  const l = words.list.left;
  if (categories.length === 0) {
    return <Card title={l.title} compact aside={<ButtonLink href={budgetHref}>{l.setUp}</ButtonLink>} />;
  }
  const rows: Row[] = categories.flatMap((c) => [
    { key: c.category, level: "category" as const, name: sortName(c.category, words), budgetMinor: c.budgetMinor, spentMinor: c.spentMinor, leftMinor: c.leftMinor },
    ...c.items.map((i) => ({ key: i.id, level: "item" as const, name: i.name, budgetMinor: i.budgetMinor, spentMinor: i.spentMinor, leftMinor: i.leftMinor })),
    ...(c.items.length > 0 && c.otherSpentMinor > 0
      ? [{ key: `${c.category}-other`, level: "other" as const, name: l.other, budgetMinor: null, spentMinor: c.otherSpentMinor, leftMinor: null }]
      : []),
  ]);
  const left = (minor: number | null) =>
    minor === null ? "" : minor < 0 ? <span className="text-danger-text">{fillWords(l.over, { amount: money(-minor) })}</span> : money(minor);
  const look = (row: Row) => (row.level === "category" ? "font-medium text-ink" : "text-muted");
  const foot = (name: string, line: LeftLine, strong: boolean) => (
    <tr className={strong ? "text-ink" : "font-normal text-ink-2"}>
      <th scope="row" className="px-3 py-1.5 text-left">
        {name}
      </th>
      <td className="px-3 py-1.5 text-right tabular-nums">{money(line.budgetMinor)}</td>
      <td className="px-3 py-1.5 text-right tabular-nums">{money(line.spentMinor)}</td>
      <td className="px-3 py-1.5 text-right tabular-nums">{left(line.leftMinor)}</td>
    </tr>
  );
  return (
    <Card title={l.title} description={l.help} aside={<ButtonLink href={budgetHref}>{words.list.edit}</ButtonLink>}>
      <DataTable
        caption={l.title}
        rows={rows}
        rowKey={(row) => row.key}
        columns={[
          { key: "name", label: words.list.category, cell: (row) => <span className={`${look(row)} ${row.level === "category" ? "" : "pl-4"}`}>{row.name}</span> },
          { key: "budget", label: l.budget, align: "right", cell: (row) => <span className={look(row)}>{row.budgetMinor === null ? "–" : money(row.budgetMinor)}</span> },
          { key: "spent", label: l.spent, align: "right", cell: (row) => <span className={look(row)}>{money(row.spentMinor)}</span> },
          { key: "left", label: l.left, align: "right", cell: (row) => <span className={look(row)}>{left(row.leftMinor)}</span> },
        ]}
        footer={
          <>
            {foot(words.list.total, total, true)}
            {year && foot(year.leftMinor < 0 ? l.yearOver : l.year, year, false)}
          </>
        }
      />
    </Card>
  );
}
