import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createTestDatabase } from "./testing";

/**
 * Receipts in Expenses (D957), against every migration applied to a real Postgres (PGlite): a fetched invoice is kept once by its vendor's
 * id with its own total and currency; a receipt added as an expense is that expense's only, and loses only the tie when the expense goes;
 * a vendor is connected once per store, its key kept encrypted and its spend whole.
 */

let db: PGlite;
let store: string;
let other: string;

const scalar = async <T = unknown>(sql: string, params: unknown[] = []) => Object.values((await db.query<Record<string, unknown>>(sql, params)).rows[0] ?? {})[0] as T;

let fileNo = 0;
const sha = () => (++fileNo).toString(16).padStart(64, "0");

type Doc = Partial<Record<"store" | "source" | "external" | "number" | "amount" | "currency" | "expense", unknown>>;
const doc = (o: Doc = {}) =>
  scalar<string>(
    `insert into commerce.books_inbox (store_id, provider_id, from_address, subject, received_at, file_path, file_name, content_type, size_bytes, sha256,
                                       source, external_id, document_number, amount_minor, currency, expense_id)
     values ($1, $2, 'Vercel', 'Vercel invoice', now(), $3, 'invoice.pdf', 'application/pdf', 100, $4, $5, $6, $7, $8, $9, $10) returning id`,
    [
      o.store ?? store,
      `p-${fileNo + 1}`,
      `${(o.store as string | undefined) ?? store}/inbox/${fileNo + 1}.pdf`,
      sha(),
      o.source ?? "email",
      o.external ?? null,
      o.number ?? null,
      o.amount ?? null,
      o.currency ?? null,
      o.expense ?? null,
    ],
  );

const expense = (storeId = store) =>
  scalar<string>(
    "insert into commerce.expenses (store_id, spent_on, amount_minor, currency, category, payee) values ($1, '2026-12-02', 21900, 'NOK', 'software', 'Vercel') returning id",
    [storeId],
  );

const connect = (o: Partial<Record<"store" | "vendor" | "secret" | "hint" | "team", unknown>> = {}) =>
  db.query(`insert into commerce.expense_connections (store_id, vendor, secret_encrypted, secret_hint, team_id) values ($1, $2, $3, $4, $5)`, [
    o.store ?? store,
    o.vendor ?? "vercel",
    o.secret ?? "v1.abc",
    o.hint ?? "…abcd",
    o.team ?? null,
  ]);

beforeAll(async () => {
  db = await createTestDatabase();
  store = await scalar<string>("insert into commerce.stores (slug, name) values ('receipts-a', 'A') returning id");
  other = await scalar<string>("insert into commerce.stores (slug, name) values ('receipts-b', 'B') returning id");
});

afterAll(async () => {
  await db.close();
});

describe("a fetched invoice", () => {
  it("is kept once per store by its vendor's id, with its total and currency as the vendor states them", async () => {
    await doc({ source: "vercel", external: "vercel:inv_1", number: "VC-1", amount: 2000, currency: "USD" });
    await expect(doc({ source: "vercel", external: "vercel:inv_1" })).rejects.toThrow(/books_inbox_external_key/);
    await expect(doc({ store: other, source: "vercel", external: "vercel:inv_1" })).resolves.toEqual(expect.any(String));
  });

  it("carries its vendor's id, and a mailed one none", async () => {
    await expect(doc({ source: "vercel" })).rejects.toThrow(/books_inbox_source/);
    await expect(doc({ source: "email", external: "vercel:inv_2" })).rejects.toThrow(/books_inbox_(source|fetched)/);
    await expect(doc({ source: "stripe", external: "stripe:in_1" })).rejects.toThrow(/books_inbox_source/);
    await expect(doc({ source: "vercel", external: "inv_3" })).rejects.toThrow(/books_inbox_fetched/);
  });

  it("has a total and a currency together, never below nought, and a number of 1 to 80 characters", async () => {
    await expect(doc({ source: "vercel", external: "vercel:inv_4", amount: 2000 })).rejects.toThrow(/books_inbox_fetched/);
    await expect(doc({ source: "vercel", external: "vercel:inv_5", currency: "USD" })).rejects.toThrow(/books_inbox_fetched/);
    await expect(doc({ source: "vercel", external: "vercel:inv_6", amount: -1, currency: "USD" })).rejects.toThrow(/books_inbox_fetched/);
    await expect(doc({ source: "vercel", external: "vercel:inv_7", number: "" })).rejects.toThrow(/books_inbox_fetched/);
    await expect(doc({ source: "vercel", external: "vercel:inv_8", number: "x".repeat(81) })).rejects.toThrow(/books_inbox_fetched/);
  });
});

describe("a receipt added as an expense", () => {
  it("is that expense's only, of its own store", async () => {
    const id = await expense();
    await doc({ expense: id });
    await expect(doc({ expense: id })).rejects.toThrow(/books_inbox_expense_key/);
    await expect(doc({ store: other, expense: id })).rejects.toThrow(/books_inbox_expense_fk/);
  });

  it("loses only its tie when the expense goes, and waits again", async () => {
    const id = await expense();
    const receipt = await doc({ expense: id });
    await db.query("delete from commerce.expenses where id = $1", [id]);
    const row = (await db.query<{ expense_id: string | null; status: string; store_id: string }>("select expense_id, status, store_id from commerce.books_inbox where id = $1", [receipt])).rows[0];
    expect(row).toEqual({ expense_id: null, status: "waiting", store_id: store });
  });
});

describe("a document of the inbox", () => {
  const row = async (id: string) =>
    (await db.query<Record<string, unknown>>("select status, expense_id, source, external_id, amount_minor, currency from commerce.books_inbox where id = $1", [id])).rows[0];
  const update = (id: string, set: string, params: unknown[] = []) => db.query(`update commerce.books_inbox set ${set} where id = $1`, [id, ...params]);

  it("is tied once to the expense it was added as, while it waits", async () => {
    const [first, second] = [await expense(), await expense()];
    const receipt = await doc();
    await update(receipt, "expense_id = $2", [first]);
    expect((await row(receipt)).expense_id).toBe(first);
    await expect(update(receipt, "expense_id = $2", [second])).rejects.toThrow(/books_inbox\.fixed/);
    const used = await doc();
    await update(used, "status = 'dismissed', decided_at = now()");
    await expect(update(used, "expense_id = $2", [second])).rejects.toThrow(/books_inbox\.fixed/);
  });

  it("loses its expense when the expense goes, whatever its state", async () => {
    const id = await expense();
    const receipt = await doc();
    await update(receipt, "expense_id = $2", [id]);
    await update(receipt, "status = 'dismissed', decided_at = now()");
    await db.query("delete from commerce.expenses where id = $1", [id]);
    expect(await row(receipt)).toMatchObject({ status: "dismissed", expense_id: null });
  });

  it("becomes the fetched invoice its file is, once, and nothing else of it changes", async () => {
    const mailed = await doc();
    await update(mailed, "status = 'dismissed', decided_at = now()");
    await update(mailed, "source = 'vercel', external_id = 'vercel:inv_m', document_number = 'VC-9', amount_minor = 2000, currency = 'USD'");
    expect(await row(mailed)).toMatchObject({ status: "dismissed", source: "vercel", external_id: "vercel:inv_m", amount_minor: 2000, currency: "USD" });
    await expect(update(mailed, "amount_minor = 1")).rejects.toThrow(/books_inbox\.fixed/);
    const other = await doc();
    await expect(update(other, "source = 'vercel', external_id = 'vercel:inv_n', subject = 'changed'")).rejects.toThrow(/books_inbox\.fixed/);
    await expect(db.query("delete from commerce.books_inbox where id = $1", [other])).rejects.toThrow(/never deleted/);
  });
});

describe("a vendor connection", () => {
  it("is one per store and vendor, Vercel or Anthropic", async () => {
    await connect();
    await expect(connect()).rejects.toThrow(/expense_connections_vendor_key/);
    await expect(connect({ store: other })).resolves.toBeTruthy();
    await expect(connect({ vendor: "supabase" })).rejects.toThrow(/expense_connections_vendor/);
  });

  it("keeps its key only encrypted, with a short hint", async () => {
    await expect(connect({ vendor: "anthropic", secret: "sk-ant-admin01-plain" })).rejects.toThrow(/expense_connections_secret/);
    await expect(connect({ vendor: "anthropic", hint: "" })).rejects.toThrow(/expense_connections_secret/);
  });

  it("names a team only for Vercel, as Vercel writes one", async () => {
    await expect(connect({ store: await scalar<string>("insert into commerce.stores (slug, name) values ('receipts-c', 'C') returning id"), team: "team_abc123" })).resolves.toBeTruthy();
    await expect(connect({ vendor: "anthropic", team: "team_abc123" })).rejects.toThrow(/expense_connections_team/);
    await expect(connect({ vendor: "anthropic", store: other, team: "abc" })).rejects.toThrow(/expense_connections_team/);
  });

  it("keeps its spend whole: an amount with its currency and period, its use within it, a problem it knows", async () => {
    const set = (values: string) => db.query(`update commerce.expense_connections set ${values} where store_id = $1 and vendor = 'vercel'`, [store]);
    await expect(set("spend_minor = 2600, spend_usage_minor = 600, spend_currency = 'USD', spend_from = '2026-12-01', spend_until = '2027-01-01'")).resolves.toBeTruthy();
    await expect(set("spend_currency = null")).rejects.toThrow(/expense_connections_spend/);
    await expect(set("spend_usage_minor = 2700")).rejects.toThrow(/expense_connections_spend/);
    await expect(set("spend_until = '2026-11-30'")).rejects.toThrow(/expense_connections_spend/);
    await expect(set("problem = 'key'")).resolves.toBeTruthy();
    await expect(set("problem = 'broken'")).rejects.toThrow(/expense_connections_problem/);
  });

  it("goes with its store's other rows only", async () => {
    expect(await scalar<number>("select count(*)::int from commerce.expense_connections where store_id = $1", [other])).toBe(1);
  });
});
