import { readFileSync } from "node:fs";
import path from "node:path";

import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createTestDatabase } from "./testing";

/**
 * Human Web's books start over on 1 January 2027 (D1043): the one-time migration, run again here on a Human Web of its own after every
 * migration is applied. Its 2026 entries, bank files, Work invoices issued before 2027 and 2026 expense budget go; drafts, clients, what is
 * dated 2027 and every other store stay; and the rules that keep posted entries and issued invoices are on again afterwards.
 */

const MIGRATION = readFileSync(path.join(process.cwd(), "supabase", "migrations", "20261217133609_human_web_starts_2027.sql"), "utf8");

let db: PGlite;
let humanWeb: string;
let book: string;
let other: string;
let otherBook: string;
let client: string;
let draft: string;
let kept2027Entry: string;

type Row = Record<string, unknown>;
const one = async <T = Row>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0];
const count = async (sql: string, params: unknown[] = []) => Number((await one<{ n: number }>(sql, params)).n);

async function openBook(storeId: string): Promise<string> {
  const { id } = await one<{ id: string }>(
    "insert into commerce.ledger_books (store_id, legal_name, country, currency, opened_on) values ($1, 'Human Web', 'NO', 'NOK', '2026-01-01') returning id",
    [storeId],
  );
  for (const [number, kind] of [
    [1500, "asset"],
    [1920, "asset"],
    [2700, "liability"],
    [3000, "income"],
  ] as const) {
    await db.query("insert into commerce.ledger_accounts (store_id, book_id, number, name, standard, kind) values ($1, $2, $3, $4, $5, $6)", [storeId, id, number, `Account ${number}`, String(number), kind]);
  }
  return id;
}

const SALE = JSON.stringify([
  { account: 1500, amount: 125_000 },
  { account: 3000, amount: -100_000 },
  { account: 2700, amount: -25_000 },
]);
const post = (bookId: string, day: string) => one<{ id: string }>("select commerce.ledger_post($1, 'S', $2::date, 'A sale', null, null, $3::jsonb, null) as id", [bookId, day, SALE]).then((r) => r.id);

async function bankFile(storeId: string, bookId: string, days: string[]): Promise<void> {
  const { id } = await one<{ id: string }>(
    `insert into commerce.bank_statements (store_id, book_id, file_name, format, currency, from_day, to_day, lines, new_lines, ledger_account)
     values ($1, $2, 'bank.csv', 'csv', 'NOK', $3, $4, $5, $5, 1920) returning id`,
    [storeId, bookId, days[0], days[days.length - 1], days.length],
  );
  for (const [n, day] of days.entries()) {
    await db.query(
      `insert into commerce.bank_lines (store_id, book_id, statement_id, ledger_account, line_key, booked_on, amount_minor, currency, text)
       values ($1, $2, $3, 1920, $4, $5, -50000, 'NOK', 'Telefon') `,
      [storeId, bookId, id, `${id}-${n}`, day],
    );
  }
}

/** An invoice brought in, issued on a day, with a line and a payment (as the import's SQL makes them). */
async function importedInvoice(storeId: string, clientId: string, issuedOn: string): Promise<string> {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('commerce.work_importing', 'on', true)");
    const { rows } = await tx.query<{ id: string }>(
      `insert into commerce.work_invoices (store_id, client_id, status, document_number, imported, legacy_number, issued_on, due_on, sent_at,
         currency, locale, payment_days, subtotal_minor, vat_minor, total_minor, seller, buyer)
       values ($1, $2, 'sent', $3, true, $3, $4, ($4::date + 14), ($4::date + time '12:00') at time zone 'Europe/Oslo',
         'NOK', 'nb-NO', 14, 100000, 25000, 125000, '{"country":"NO"}'::jsonb, '{"name":"Kunde","country":"NO"}'::jsonb) returning id`,
      [storeId, clientId, `T-${issuedOn}`, issuedOn],
    );
    const id = rows[0].id;
    await tx.query(
      `insert into commerce.work_invoice_lines (store_id, invoice_id, position, description, quantity_hundredths, unit_price_minor, vat_category, vat_rate, excl_minor, vat_minor, incl_minor)
       values ($1, $2, 0, 'Konsulentbistand', 100, 100000, 'standard', 0.25, 100000, 25000, 125000)`,
      [storeId, id],
    );
    await tx.query("insert into commerce.work_invoice_payments (store_id, invoice_id, amount_minor, currency, received_on, method) values ($1, $2, 125000, 'NOK', ($3::date + 10), 'bank')", [
      storeId,
      id,
      issuedOn,
    ]);
    await tx.query("select commerce.work_event($1, 'invoice', $2, 'invoice.imported', '{}'::jsonb, null)", [storeId, id]);
    return id;
  });
}

beforeAll(async () => {
  db = await createTestDatabase();
  humanWeb = (await one<{ id: string }>("insert into commerce.stores (slug, name, country, modules) values ('human-web', 'Human Web', 'NO', array['work']) returning id")).id;
  other = (await one<{ id: string }>("insert into commerce.stores (slug, name, country, modules) values ('another-consultancy', 'Another', 'NO', array['work']) returning id")).id;
  book = await openBook(humanWeb);
  otherBook = await openBook(other);
  for (const day of ["2026-03-01", "2026-06-01", "2026-11-30"]) await post(book, day);
  kept2027Entry = await post(book, "2027-01-04");
  await post(otherBook, "2026-03-01");
  await bankFile(humanWeb, book, ["2025-11-03", "2026-05-02"]);
  await bankFile(other, otherBook, ["2026-05-02"]);

  client = (await one<{ id: string }>("insert into commerce.work_clients (store_id, name, country, currency) values ($1, 'Kunde', 'NO', 'NOK') returning id", [humanWeb])).id;
  const otherClient = (await one<{ id: string }>("insert into commerce.work_clients (store_id, name, country, currency) values ($1, 'Kunde', 'NO', 'NOK') returning id", [other])).id;
  await importedInvoice(humanWeb, client, "2024-09-10");
  await importedInvoice(humanWeb, client, "2026-10-01");
  await importedInvoice(other, otherClient, "2026-10-01");
  draft = (await one<{ id: string }>("insert into commerce.work_invoices (store_id, client_id, status, currency) values ($1, $2, 'draft', 'NOK') returning id", [humanWeb, client])).id;

  for (const [storeId, year] of [
    [humanWeb, 2026],
    [humanWeb, 2027],
    [other, 2026],
  ] as const) {
    await db.query("insert into commerce.expense_budgets (store_id, year, category, months, currency) values ($1, $2, 'phone', $3, 'NOK')", [storeId, year, Array(12).fill(50_000)]);
  }

  await db.exec(MIGRATION);
});

afterAll(async () => {
  await db.close();
});

describe("Human Web's books start over on 1 January 2027 (D1043)", () => {
  it("opens the books on 1 January 2027 and keeps only what is dated from then", async () => {
    expect((await one<{ opened_on: string }>("select opened_on::text from commerce.ledger_books where id = $1", [book])).opened_on).toBe("2027-01-01");
    expect(await count("select count(*) as n from commerce.ledger_entries where book_id = $1 and entry_date < '2027-01-01'", [book])).toBe(0);
    expect(await count("select count(*) as n from commerce.ledger_entries where id = $1", [kept2027Entry])).toBe(1);
    expect(await count("select count(*) as n from commerce.ledger_counters where book_id = $1 and year = 2026", [book])).toBe(0);
    expect(await count("select count(*) as n from commerce.ledger_counters where book_id = $1 and year = 2027", [book])).toBe(1);
    expect(await count("select count(*) as n from commerce.ledger_accounts where book_id = $1", [book])).toBe(4);
  });

  it("takes away the bank files, the invoices issued before 2027 and the 2026 budget, and keeps the draft and the client", async () => {
    expect(await count("select count(*) as n from commerce.bank_lines where store_id = $1", [humanWeb])).toBe(0);
    expect(await count("select count(*) as n from commerce.bank_statements where store_id = $1", [humanWeb])).toBe(0);
    expect(await count("select count(*) as n from commerce.work_invoices where store_id = $1 and issued_on is not null", [humanWeb])).toBe(0);
    expect(await count("select count(*) as n from commerce.work_invoice_payments where store_id = $1", [humanWeb])).toBe(0);
    expect(await count("select count(*) as n from commerce.work_events where store_id = $1 and entity_type = 'invoice' and entity_id <> $2", [humanWeb, draft])).toBe(0);
    expect(await count("select count(*) as n from commerce.work_invoices where id = $1", [draft])).toBe(1);
    expect(await count("select count(*) as n from commerce.work_clients where id = $1", [client])).toBe(1);
    expect(await count("select count(*) as n from commerce.expense_budgets where store_id = $1 and year = 2026", [humanWeb])).toBe(0);
    expect(await count("select count(*) as n from commerce.expense_budgets where store_id = $1 and year = 2027", [humanWeb])).toBe(1);
    const audit = await one<{ details: Record<string, unknown> }>("select details from commerce.audit_log where store_id = $1 and action = 'work.ledger_books_started_over'", [humanWeb]);
    expect(audit.details).toMatchObject({ ledger_entries: 3, bank_lines: 2, bank_statements: 1, work_invoices: 2, expense_budgets: 1 });
  });

  it("leaves every other store as it was", async () => {
    expect((await one<{ opened_on: string }>("select opened_on::text from commerce.ledger_books where id = $1", [otherBook])).opened_on).toBe("2026-01-01");
    expect(await count("select count(*) as n from commerce.ledger_entries where book_id = $1", [otherBook])).toBe(1);
    expect(await count("select count(*) as n from commerce.bank_lines where store_id = $1", [other])).toBe(1);
    expect(await count("select count(*) as n from commerce.work_invoices where store_id = $1", [other])).toBe(1);
    expect(await count("select count(*) as n from commerce.expense_budgets where store_id = $1", [other])).toBe(1);
  });

  it("switches the rules on again: a posted entry and an issued invoice are kept, and the first day moves only back", async () => {
    await expect(db.query("delete from commerce.ledger_entries where id = $1", [kept2027Entry])).rejects.toThrow(/ledger\.fixed/);
    await expect(db.query("delete from commerce.ledger_entries where book_id = $1", [otherBook])).rejects.toThrow(/ledger\.fixed/);
    await expect(db.query("delete from commerce.work_invoices where store_id = $1 and issued_on is not null", [other])).rejects.toThrow(/work_invoice\.immutable/);
    await expect(db.query("delete from commerce.work_events where store_id = $1", [other])).rejects.toThrow(/append-only/);
    await expect(db.query("update commerce.ledger_books set opened_on = '2027-02-01' where id = $1", [book])).rejects.toThrow(/ledger_books\.fixed/);
    await expect(db.query("delete from commerce.ledger_books where id = $1", [book])).rejects.toThrow(/ledger_books\.kept/);
  });

  it("does nothing a second time, nor where Human Web's 2026 book is not", async () => {
    await db.exec(MIGRATION);
    expect(await count("select count(*) as n from commerce.audit_log where store_id = $1 and action = 'work.ledger_books_started_over'", [humanWeb])).toBe(1);
    expect(await count("select count(*) as n from commerce.ledger_entries where book_id = $1", [otherBook])).toBe(1);
  });
});
