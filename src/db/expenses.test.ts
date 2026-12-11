import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createTestDatabase } from "./testing";

/**
 * Expenses (D953): the owner's own expenses, their rules and their budget per category, against every migration applied to a real Postgres
 * (PGlite). A bank line sorted one by one is an expense once, and goes with its line.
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
