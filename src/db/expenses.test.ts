import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createTestDatabase } from "./testing";

/**
 * Expenses (D953): the owner's own expenses, their rules and their budget per category, against every migration applied to a real Postgres
 * (PGlite). A bank line sorted one by one is an expense once, and goes with its line. A budget's items go with it, and a statement uploaded
 * in Expenses without books keeps its lines without a book, once a store (D956).
 */

let db: PGlite;
let store: string;
let other: string;
let book: string;
let statement: string;

const scalar = async <T = unknown>(sql: string, params: unknown[] = []) => Object.values((await db.query<Record<string, unknown>>(sql, params)).rows[0] ?? {})[0] as T;
const rejects = (sql: string, params: unknown[], pattern: RegExp) => expect(db.query(sql, params)).rejects.toThrow(pattern);

let lineNo = 0;
const bankLine = (storeId = store, bookId = book, statementId = statement, amount = -133_900) =>
  scalar<string>(
    `insert into commerce.bank_lines (store_id, book_id, statement_id, ledger_account, line_key, booked_on, amount_minor, currency, text)
     values ($1, $2, $3, 1920, $4, '2026-11-03', $5, 'NOK', 'Giro 6219 Viken Fiber AS Efaktura') returning id`,
    [storeId, bookId, statementId, `key-${++lineNo}`, amount],
  );

const expense = (values: Partial<Record<"store" | "day" | "amount" | "category" | "payee" | "note" | "line", unknown>> = {}) =>
  db.query<{ id: string }>(
    `insert into commerce.expenses (store_id, spent_on, amount_minor, currency, category, payee, note, bank_line_id)
     values ($1, $2, $3, 'NOK', $4, $5, $6, $7) returning id`,
    [values.store ?? store, values.day ?? "2026-11-03", values.amount ?? 133_900, values.category ?? "phone", values.payee ?? "Viken Fiber AS", values.note ?? null, values.line ?? null],
  );

async function openBook(storeId: string): Promise<{ book: string; statement: string }> {
  const bookId = await scalar<string>(
    "insert into commerce.ledger_books (store_id, legal_name, country, currency, opened_on) values ($1, 'Test AS', 'NO', 'NOK', '2026-01-01') returning id",
    [storeId],
  );
  const statementId = await scalar<string>(
    `insert into commerce.bank_statements (store_id, book_id, file_name, format, currency, from_day, to_day, lines, new_lines, ledger_account)
     values ($1, $2, 'nov.xml', 'camt053', 'NOK', '2026-11-01', '2026-11-30', 1, 1, 1920) returning id`,
    [storeId, bookId],
  );
  return { book: bookId, statement: statementId };
}

beforeAll(async () => {
  db = await createTestDatabase();
  store = await scalar<string>("insert into commerce.stores (slug, name) values ('expenses-a', 'A') returning id");
  other = await scalar<string>("insert into commerce.stores (slug, name) values ('expenses-b', 'B') returning id");
  ({ book, statement } = await openBook(store));
});

afterAll(async () => {
  await db.close();
});

describe("an expense", () => {
  it("is an amount above nought, a category's key, a payee of one to 80 characters and a note of up to 500", async () => {
    await expense();
    await expense({ category: "not_expense", note: "Moved to savings" });
    await rejects(`insert into commerce.expenses (store_id, spent_on, amount_minor, currency, category, payee) values ($1, '2026-11-03', 0, 'NOK', 'phone', 'x')`, [store], /expenses_amount/);
    await expect(expense({ amount: -100 })).rejects.toThrow(/expenses_amount/);
    await expect(expense({ category: "Phone bill" })).rejects.toThrow(/expenses_category/);
    await expect(expense({ payee: "  " })).rejects.toThrow(/expenses_payee/);
    await expect(expense({ payee: "x".repeat(81) })).rejects.toThrow(/expenses_payee/);
    await expect(expense({ note: "" })).rejects.toThrow(/expenses_note/);
    await expect(expense({ note: "x".repeat(501) })).rejects.toThrow(/expenses_note/);
  });

  it("sorts a bank line once, only the store's own, and goes with the line", async () => {
    const line = await bankLine();
    const { rows } = await expense({ line });
    await expect(expense({ line, category: "office" })).rejects.toThrow(/expenses_bank_line_once/);
    // Another store's expense cannot be tied to this store's line.
    await expect(expense({ store: other, line })).rejects.toThrow(/expenses_bank_line_fk/);
    // Expenses added by hand are many without a line.
    await expense();
    await expense();
    await db.query("delete from commerce.bank_lines where id = $1", [line]);
    expect(await scalar("select count(*)::int from commerce.expenses where id = $1", [rows[0].id])).toBe(0);
  });
});

describe("an expense paid in another currency (D1009)", () => {
  const paid = (minor: unknown, currency: unknown, rate: unknown, on: unknown) =>
    db.query<{ id: string }>(
      `insert into commerce.expenses (store_id, spent_on, amount_minor, currency, category, payee, paid_minor, paid_currency, paid_rate, rate_on)
       values ($1, '2026-12-14', 21345, 'NOK', 'software', 'Vercel', $2, $3, $4, $5) returning id`,
      [store, minor, currency, rate, on],
    );

  it("keeps what was paid, its currency and the rate, all four or none", async () => {
    const { rows } = await paid(2_000, "USD", "10.6725", "2026-12-14");
    expect(await scalar("select paid_rate::text from commerce.expenses where id = $1", [rows[0].id])).toBe("10.6725000000");
    expect((await paid(null, null, null, null)).rows).toHaveLength(1);
    await expect(paid(2_000, "USD", null, "2026-12-14")).rejects.toThrow(/expenses_paid/);
    await expect(paid(2_000, null, "10.6", "2026-12-14")).rejects.toThrow(/expenses_paid/);
  });

  it("is in another currency than the store's, above nought, at a rate above nought", async () => {
    await expect(paid(2_000, "NOK", "1", "2026-12-14")).rejects.toThrow(/expenses_paid/);
    await expect(paid(0, "USD", "10.6", "2026-12-14")).rejects.toThrow(/expenses_paid/);
    await expect(paid(2_000, "usd", "10.6", "2026-12-14")).rejects.toThrow(/expenses_paid/);
    await expect(paid(2_000, "USD", "0", "2026-12-14")).rejects.toThrow(/expenses_paid/);
  });
});

describe("a rule", () => {
  it("is three to 60 lower-case characters of words, once a store, the owner's or the AI's", async () => {
    await db.query("insert into commerce.expense_rules (store_id, match_text, category) values ($1, 'viken fiber', 'phone')", [store]);
    expect(await scalar("select by from commerce.expense_rules where store_id = $1 and match_text = 'viken fiber'", [store])).toBe("owner");
    await db.query("insert into commerce.expense_rules (store_id, match_text, category, by) values ($1, 'viken fiber', 'phone', 'ai')", [other]);
    await rejects("insert into commerce.expense_rules (store_id, match_text, category) values ($1, 'viken fiber', 'office')", [store], /expense_rules_words/);
    await rejects("insert into commerce.expense_rules (store_id, match_text, category) values ($1, 'ab', 'office')", [store], /expense_rules_match_text/);
    await rejects("insert into commerce.expense_rules (store_id, match_text, category) values ($1, 'Viken Fiber AS', 'office')", [store], /expense_rules_match_text/);
    await rejects("insert into commerce.expense_rules (store_id, match_text, category) values ($1, $2, 'office')", [store, "x".repeat(61)], /expense_rules_match_text/);
    await rejects("insert into commerce.expense_rules (store_id, match_text, category, by) values ($1, 'rema tønsberg', 'meals', 'robot')", [store], /expense_rules_by/);
    await rejects("insert into commerce.expense_rules (store_id, match_text, category) values ($1, 'rema tønsberg', 'Meals!')", [store], /expense_rules_category/);
  });
});

describe("a budget", () => {
  it("is twelve amounts of nought or more for a category of a year, once, never for what is no expense", async () => {
    await db.query("insert into commerce.expense_budgets (store_id, year, category, months, currency) values ($1, 2027, 'phone', $2, 'NOK')", [store, Array(12).fill(134_000)]);
    await rejects("insert into commerce.expense_budgets (store_id, year, category, months, currency) values ($1, 2027, 'phone', $2, 'NOK')", [store, Array(12).fill(1)], /expense_budgets_key/);
    await rejects("insert into commerce.expense_budgets (store_id, year, category, months, currency) values ($1, 2027, 'rent', $2, 'NOK')", [store, Array(11).fill(1)], /expense_budgets_months/);
    await rejects("insert into commerce.expense_budgets (store_id, year, category, months, currency) values ($1, 2027, 'rent', $2, 'NOK')", [store, [...Array(11).fill(1), -1]], /expense_budgets_months/);
    await rejects("insert into commerce.expense_budgets (store_id, year, category, months, currency) values ($1, 2027, 'rent', $2, 'NOK')", [store, [...Array(11).fill(1), null]], /expense_budgets_months/);
    await rejects("insert into commerce.expense_budgets (store_id, year, category, months, currency) values ($1, 2027, 'not_expense', $2, 'NOK')", [store, Array(12).fill(1)], /expense_budgets_category/);
    await rejects("insert into commerce.expense_budgets (store_id, year, category, months, currency) values ($1, 1999, 'rent', $2, 'NOK')", [store, Array(12).fill(1)], /expense_budgets_year/);
  });
});

describe("a budget's items (D956)", () => {
  const item = (values: Partial<Record<"store" | "year" | "category" | "name" | "amount" | "every" | "month", unknown>> = {}) =>
    db.query(
      `insert into commerce.expense_budget_items (store_id, year, category, name, amount_minor, every, paid_month, currency)
       values ($1, $2, $3, $4, $5, $6, $7, 'NOK')`,
      [values.store ?? store, values.year ?? 2028, values.category ?? "software", values.name ?? "Shopify", values.amount ?? 42_900, values.every ?? "month", values.month ?? null],
    );

  it("belong to a category's budget of the year, are named, above nought, monthly or yearly with a month, and go with the budget", async () => {
    await expect(item()).rejects.toThrow(/expense_budget_items_budget_fk/);
    await db.query("insert into commerce.expense_budgets (store_id, year, category, months, currency) values ($1, 2028, 'software', $2, 'NOK')", [store, Array(12).fill(0)]);
    await item();
    await item({ name: "Figma", amount: 180_000, every: "year", month: 3 });
    await item({ name: "Notion", amount: 96_000, every: "year" });
    await expect(item({ name: " " })).rejects.toThrow(/expense_budget_items_name/);
    await expect(item({ amount: 0 })).rejects.toThrow(/expense_budget_items_amount/);
    await expect(item({ every: "week" })).rejects.toThrow(/expense_budget_items_every/);
    await expect(item({ month: 3 })).rejects.toThrow(/expense_budget_items_paid_month/);
    await expect(item({ every: "year", month: 13 })).rejects.toThrow(/expense_budget_items_paid_month/);
    // Another store's budget is not this store's: the key holds the store.
    await expect(item({ store: other })).rejects.toThrow(/expense_budget_items_budget_fk/);
    await db.query("delete from commerce.expense_budgets where store_id = $1 and year = 2028 and category = 'software'", [store]);
    expect(await scalar("select count(*)::int from commerce.expense_budget_items where store_id = $1", [store])).toBe(0);
  });
});

describe("a statement uploaded without books (D956)", () => {
  const bookless = async (storeId: string) =>
    scalar<string>(
      `insert into commerce.bank_statements (store_id, book_id, ledger_account, file_name, format, currency, from_day, to_day, lines, new_lines)
       values ($1, null, null, 'dec.csv', 'csv', 'NOK', '2026-12-01', '2026-12-31', 1, 1) returning id`,
      [storeId],
    );
  const line = (storeId: string, statementId: string, key: string, bookId: string | null = null, account: number | null = null) =>
    db.query<{ id: string }>(
      `insert into commerce.bank_lines (store_id, book_id, statement_id, ledger_account, line_key, booked_on, amount_minor, currency, text)
       values ($1, $2, $3, $4, $5, '2026-12-03', -34_900, 'NOK', 'Varekjøp Rema 1000') returning id`,
      [storeId, bookId, statementId, account, key],
    );

  it("has neither a book nor an account, and its lines are kept once a store, never matched to entries", async () => {
    const mine = await bookless(store);
    await line(store, mine, "dec-1");
    await expect(line(store, mine, "dec-1")).rejects.toThrow(/bank_lines_bookless_key/);
    // Another store's line with the same key is its own.
    await line(other, await bookless(other), "dec-1");
    // A book's line may carry the key too: the books take a bookless line over (`importBankStatement()`).
    await line(store, statement, "dec-1", book, 1920);
    await expect(line(store, mine, "dec-2", null, 1920)).rejects.toThrow(/bank_lines_book_account/);
    await expect(line(store, mine, "dec-3", book, null)).rejects.toThrow(/bank_lines_book_account/);
    await rejects(
      `insert into commerce.bank_statements (store_id, book_id, file_name, format, currency, from_day, to_day, lines, new_lines)
       values ($1, null, 'dec.csv', 'csv', 'NOK', '2026-12-01', '2026-12-31', 1, 1)`,
      [store],
      /bank_statements_book_account/,
    );
    const { rows } = await line(store, mine, "dec-4");
    await rejects("update commerce.bank_lines set payment_ref = $2 where id = $1", [rows[0].id, `shop_payment:${rows[0].id}`], /bank_lines_bookless/);
  });
});

describe("a regular expense", () => {
  it("is a row of the register of D503 whose kind is any category, a purchase or not", async () => {
    for (const kind of ["software", "salaries", "loans", "bank_fees"]) {
      await db.query(
        `insert into commerce.recurring_costs (store_id, name, match_text, kind, vat_rate, every, amount_minor, currency, started_on)
         values ($1, $2, $2, $3, 0, 'month', 1000, 'NOK', '2026-01-01')`,
        [store, `Cost ${kind}`, kind],
      );
    }
    expect(await scalar("select count(*)::int from commerce.recurring_costs where store_id = $1", [store])).toBe(4);
  });
});
