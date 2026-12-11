import type { Period } from "./expenses";

/**
 * Where Expenses lives in the admin (D953): beside Income at the store owner's level. `/admin/account/expenses` is every store the
 * person owns; one store's own screens are under `/admin/account/expenses/s/{store}`, as Income's (D123). Build every Expenses link
 * with these, never by hand.
 */
export const EXPENSES_ROOT = "/admin/account/expenses";

/** One store's Expenses, for example `${expensesBase("acme")}/budget`. */
export const expensesBase = (storeSlug: string): string => `${EXPENSES_ROOT}/s/${storeSlug}`;

/** A receipt's file in Expenses (D957): a document of the books' inbox, opened in the browser. */
export const receiptHref = (storeSlug: string, documentId: string): string => `${expensesBase(storeSlug)}/receipts/${documentId}`;

/** A store's sections, after its base: the overview, the payments to sort, the list, the budget, the regular expenses and the receipts (D957). */
export const EXPENSE_SECTIONS = [
  { path: "", key: "overview" },
  { path: "/sort", key: "sort" },
  { path: "/list", key: "list" },
  { path: "/budget", key: "budget" },
  { path: "/regular", key: "regular" },
  { path: "/receipts", key: "receipts" },
] as const;
export type ExpenseSectionKey = (typeof EXPENSE_SECTIONS)[number]["key"];

/** The store an Expenses address is in and what follows it, or null for every store's page. */
export function storeOfExpensesPath(pathname: string): { slug: string; rest: string } | null {
  if (!pathname.startsWith(`${EXPENSES_ROOT}/s/`)) return null;
  const [slug, ...rest] = pathname.slice(EXPENSES_ROOT.length + 3).split("/");
  return slug ? { slug: decodeURIComponent(slug), rest: rest.length > 0 ? `/${rest.join("/")}` : "" } : null;
}

/** The section an address after a store's base is in ("" is the overview). */
export function expenseSectionOf(rest: string): ExpenseSectionKey {
  const first = /^\/[^/?#]+/.exec(rest)?.[0] ?? "";
  return EXPENSE_SECTIONS.find((s) => s.path === first)?.key ?? "overview";
}

/**
 * The period a page's address asks for: `?month=2026-11`, or `?year=2026` for the whole year; this month when it asks for neither or
 * for something else. Years from 2000 to 2100.
 */
export function periodOf(query: { month?: unknown; year?: unknown }, today: string): Period {
  const month = typeof query.month === "string" ? /^(\d{4})-(0[1-9]|1[0-2])$/.exec(query.month) : null;
  if (month && Number(month[1]) >= 2000 && Number(month[1]) <= 2100) return { year: Number(month[1]), month: Number(month[2]) };
  const year = typeof query.year === "string" && /^\d{4}$/.test(query.year) ? Number(query.year) : null;
  if (year !== null && year >= 2000 && year <= 2100) return { year, month: null };
  return { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) };
}

/** A period as an address's query: `month=2026-11` or `year=2026`. */
export const periodQuery = (p: Period): string => (p.month === null ? `year=${p.year}` : `month=${p.year}-${String(p.month).padStart(2, "0")}`);

/** The period before or after: the month before or after, or the year. */
export function periodStep(p: Period, by: -1 | 1): Period {
  if (p.month === null) return { year: p.year + by, month: null };
  const m = p.month + by;
  return m < 1 ? { year: p.year - 1, month: 12 } : m > 12 ? { year: p.year + 1, month: 1 } : { year: p.year, month: m };
}
