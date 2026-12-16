import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createInvoiceStore, scalar as q0 } from "./invoice-fixture";
import { createTestDatabase } from "./testing";

/** A form's enquiries and sign-ups as ad conversions (D1027), as the database holds them: consent first, each conversion of one thing. */

let db: PGlite;
let store: string;

const scalar = <T = unknown>(sql: string, params: unknown[] = []) => q0<T>(db, sql, params);
const rejects = (sql: string, params: unknown[], pattern: RegExp) => expect(db.query(sql, params)).rejects.toThrow(pattern);
const submission = (extra = "", values: unknown[] = []) =>
  scalar<string>(
    `insert into commerce.form_submissions (store_id, block_id, kind, visitor, status, path, locale${extra ? `, ${extra}` : ""})
     values ($1, 'contact', 'message', 'v', 'sent', '/', 'nb'${values.map((_, i) => `, $${i + 2}`).join("")}) returning id`,
    [store, ...values],
  );

beforeAll(async () => {
  db = await createTestDatabase();
  store = await createInvoiceStore(db, "form-ads");
});

afterAll(async () => {
  await db.close();
});

describe("form ad conversions (D1027)", () => {
  it("keeps a submission's ad ids and email hash only with the consent's moment beside them", async () => {
    await rejects(
      "insert into commerce.form_submissions (store_id, block_id, kind, visitor, status, path, locale, ad_signals) values ($1, 'c', 'message', 'v', 'sent', '/', 'nb', '{}'::jsonb)",
      [store],
      /form_submissions_ad_consent/,
    );
    await rejects(
      "insert into commerce.form_submissions (store_id, block_id, kind, visitor, status, path, locale, ad_consent_at, ad_email_hash) values ($1, 'c', 'message', 'v', 'sent', '/', 'nb', now(), 'kari@example.com')",
      [store],
      /form_submissions_ad_email_hash/,
    );
    expect(await submission("ad_consent_at, ad_signals, ad_email_hash", [new Date().toISOString(), "{}", "a".repeat(64)])).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("makes a conversion of an order (checkout, purchase) or of a submission (lead, sign-up), never both, and each once", async () => {
    const id = await submission();
    const insert = (cols: string, values: unknown[]) =>
      db.query(`insert into commerce.ad_conversions (store_id, platform, ${cols}) values ($1, 'meta', ${values.map((_, i) => `$${i + 2}`).join(", ")})`, [store, ...values]);
    await insert("submission_id, event", [id, "lead"]);
    await expect(insert("submission_id, event", [id, "lead"])).rejects.toThrow(/ad_conversions_form_once/);
    await expect(insert("submission_id, event", [id, "purchase"])).rejects.toThrow(/ad_conversions_subject/);
    await expect(insert("event", ["lead"])).rejects.toThrow(/ad_conversions_subject/);
    await insert("submission_id, event", [id, "sign_up"]);
    // The conversions go with the submission when it is removed (after 30 days, or with the person).
    await db.query("delete from commerce.form_submissions where id = $1", [id]);
    expect(await scalar<number>("select count(*)::int from commerce.ad_conversions where submission_id = $1", [id])).toBe(0);
  });
});
