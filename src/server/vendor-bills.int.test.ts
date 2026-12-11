import { createHash } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));

const { closeDb, db } = await import("@/db/client");
const bills = await import("./vendor-bills");
const receipts = await import("./expense-receipts");

import type { Membership } from "./auth";
import type { DocumentStorage } from "./invoice-storage";
import type { VendorFetch } from "./vendor-bills";

type Row = Record<string, unknown>;

/**
 * Vendors' bills in Expenses (D957) against a real database, with Vercel, Anthropic and the bucket as stand-ins: a key is tried before it is
 * kept, and kept only encrypted; Vercel's paid invoices come in once each with their PDF, a mailed copy of the same file becoming the
 * fetched one, and one whose PDF cannot be had passed over; the spend so far is kept; a receipt is added as an expense once, and loses only
 * its tie when the expense goes; disconnecting leaves the invoices.
 */

const run = Date.now().toString(36);
const secretKey = Buffer.alloc(32, 7);
const NOW = new Date("2026-12-11T10:00:00Z");
afterAll(async () => closeDb());

function memoryBucket(): DocumentStorage & { files: Map<string, Uint8Array> } {
  const files = new Map<string, Uint8Array>();
  return {
    files,
    async upload(path, bytes) {
      if (files.has(path)) return false;
      files.set(path, bytes);
      return true;
    },
    async download(path) {
      return files.get(path) ?? null;
    },
    async remove(paths) {
      for (const p of paths) files.delete(p);
      return true;
    },
  };
}

const pdf = (text: string) => new TextEncoder().encode(`%PDF-1.7\n% ${text}\n%%EOF\n`);
const PDFS: Record<string, Uint8Array | null> = {
  "https://files.example.com/inv_1.pdf": pdf("Vercel invoice VC-1"),
  "https://files.example.com/inv_2.pdf": pdf("Vercel invoice VC-2"),
  "https://files.example.com/inv_3.pdf": null,
};
const invoice = (n: number, withPdf = true) => ({
  id: `inv_${n}`,
  invoiceNumber: `VC-${n}`,
  status: "paid",
  currency: "usd",
  total: `${n * 10}.00`,
  issuedAt: `2026-1${n}-01T08:00:00.000Z`.replace("2026-13", "2026-12"),
  statusTransitions: { paidAt: `2026-12-0${n}T09:00:00.000Z` },
  ...(withPdf ? { pdfDownloadUrl: `https://files.example.com/inv_${n}.pdf` } : {}),
});
const CHARGES = [
  { BilledCost: 20, BillingCurrency: "USD", BillingPeriodStart: "2026-12-01T08:00:00Z", BillingPeriodEnd: "2027-01-01T08:00:00Z", ChargePeriodEnd: "2026-12-11T08:00:00Z", ChargeCategory: "Purchase" },
  { BilledCost: 6.004, BillingCurrency: "USD", BillingPeriodStart: "2026-12-01T08:00:00Z", BillingPeriodEnd: "2027-01-01T08:00:00Z", ChargePeriodEnd: "2026-12-11T08:00:00Z", ChargeCategory: "Usage" },
]
  .map((c) => JSON.stringify(c))
  .join("\n");

const asked: string[] = [];
const vendorFetch = (good: string) => (async (url: string, init: { headers: Record<string, string> }) => {
  asked.push(url);
  const key = init.headers.Authorization?.replace("Bearer ", "") ?? init.headers["x-api-key"];
  if (key !== good) return new Response("{}", { status: 401 });
  const u = new URL(url);
  if (u.pathname === "/v2/teams") return Response.json({ teams: [{ id: "team_abc123" }] });
  if (u.pathname === "/v1/invoices") return Response.json({ data: [invoice(1), invoice(2, false), invoice(3)], hasMore: false });
  if (u.pathname === "/v1/invoices/inv_2") return Response.json(invoice(2));
  if (u.pathname === "/v1/billing/charges") return new Response(CHARGES);
  if (u.pathname === "/v1/organizations/analytics/cost") return Response.json({ data: [{ cost: { currency: "USD", amount: "41280.500000" } }], has_more: false });
  return new Response("{}", { status: 404 });
}) as unknown as VendorFetch;
const download = async (url: string) => PDFS[url] ?? null;

let stores = 0;
async function owner(): Promise<Membership> {
  const name = `bills-${run}-${++stores}`;
  const [request] = await db().execute<Row>(sql`insert into commerce.access_requests (email, name, store_name) values (${`${name}@example.com`}, 'W', 'Regninger') returning id`);
  await db().execute(sql`select commerce.approve_access_request(${String(request.id)}::uuid, ${name}, 'Regninger', null)`);
  const [account] = await db().execute<Row>(sql`select id from commerce.accounts where email = ${`${name}@example.com`}`);
  const [store] = await db().execute<Row>(sql`select id from commerce.stores where slug = ${name}`);
  return { account: { id: String(account.id) }, store: { id: String(store.id), slug: name, timeZone: "Europe/Oslo" } } as unknown as Membership;
}

const VERCEL_KEY = "vcp_0123456789abcdefWXYZ";
const ADMIN_KEY = "sk-ant-admin01-0123456789abcdef";

describe("vendors' bills (D957)", () => {
  it("keeps a key only when the vendor takes it, then fetches each paid invoice once with its PDF and the spend so far", async () => {
    const member = await owner();
    const storeId = member.store.id;
    const bucket = memoryBucket();
    const deps = { fetch: vendorFetch(VERCEL_KEY), download, storage: bucket, now: NOW, secretKey };

    expect(await bills.connectVendor(member, "vercel", "short", "", deps)).toEqual({ ok: false, problem: "key" });
    expect(await bills.connectVendor(member, "vercel", "vcp_wrongwrongwrongwrong", "", deps)).toEqual({ ok: false, problem: "key" });
    expect(await bills.connectVendor(member, "vercel", VERCEL_KEY, "not-a-team", deps)).toEqual({ ok: false, problem: "team" });
    expect(await bills.connectVendor(member, "vercel", VERCEL_KEY, "", { ...deps, secretKey: null })).toEqual({ ok: false, problem: "no_key" });
    expect(await bills.vendorConnections(storeId)).toEqual([]);

    // The first invoice's file came by mail before Vercel was connected: it becomes the fetched invoice, not a second document.
    await db().execute(sql`
      insert into commerce.books_inbox (store_id, provider_id, from_address, subject, received_at, file_path, file_name, content_type, size_bytes, sha256)
      values (${storeId}::uuid, ${`mail-${run}`}, 'billing@vercel.com', 'Your invoice', now(), ${`${storeId}/inbox/mailed.pdf`}, 'mailed.pdf', 'application/pdf', 40,
              ${createHash("sha256").update(PDFS["https://files.example.com/inv_1.pdf"]!).digest("hex")})`);

    // Two invoices kept now (the third's PDF cannot be had), within the first reading's three.
    expect(await bills.connectVendor(member, "vercel", VERCEL_KEY, "", deps)).toEqual({ ok: true, kept: 2 });
    const [stored] = await db().execute<Row>(sql`select secret_encrypted, secret_hint, team_id from commerce.expense_connections where store_id = ${storeId}::uuid`);
    expect(String(stored.secret_encrypted)).toMatch(/^v[12]\./);
    expect(String(stored.secret_encrypted)).not.toContain(VERCEL_KEY);
    expect(stored).toMatchObject({ secret_hint: "vcp_…WXYZ", team_id: "team_abc123" });

    const docs = await db().execute<Row>(sql`
      select source, external_id, document_number, amount_minor::int as amount, currency, from_address, file_path from commerce.books_inbox
       where store_id = ${storeId}::uuid order by external_id`);
    expect(docs.map((d) => [d.source, d.external_id, d.document_number, d.amount, d.currency, d.from_address])).toEqual([
      ["vercel", "vercel:inv_1", "VC-1", 1000, "USD", "billing@vercel.com"],
      ["vercel", "vercel:inv_2", "VC-2", 2000, "USD", "Vercel"],
    ]);
    expect(bucket.files.has(String(docs[1].file_path))).toBe(true);

    const [connection] = await bills.vendorConnections(storeId);
    expect(connection).toMatchObject({ vendor: "vercel", hint: "vcp_…WXYZ", teamId: "team_abc123", invoicesKept: 2, problem: null });
    expect(connection.spend).toMatchObject({ currency: "USD", spentMinor: 2600, usageMinor: 600, from: "2026-12-01", until: "2027-01-01" });
    const [audited] = await db().execute<Row>(sql`select details from commerce.audit_log where store_id = ${storeId}::uuid and action = 'expenses.vendor_connected'`);
    expect(JSON.stringify(audited.details)).not.toContain(VERCEL_KEY);

    // Read again: nothing new, nothing twice; the invoice without its PDF is still passed over.
    expect(await bills.syncConnection(storeId, "vercel", deps)).toEqual({ kept: 0, more: false, problem: null });
    expect(await db().execute<Row>(sql`select 1 from commerce.books_inbox where store_id = ${storeId}::uuid`)).toHaveLength(2);

    // The dispatcher reads a connection once it is due, with whatever the vendor says: a key it refuses now is kept as the problem.
    await db().execute(sql`update commerce.expense_connections set due_at = now() - interval '1 minute' where store_id = ${storeId}::uuid`);
    expect(await bills.syncVendorBills({ ...deps, fetch: vendorFetch("another") })).toBeGreaterThanOrEqual(1);
    expect((await bills.vendorConnections(storeId))[0].problem).toBe("key");

    expect(await bills.disconnectVendor(member, "vercel")).toBe(true);
    expect(await bills.vendorConnections(storeId)).toEqual([]);
    expect(await db().execute<Row>(sql`select 1 from commerce.books_inbox where store_id = ${storeId}::uuid`)).toHaveLength(2);
  });

  it("keeps the Claude API's spend this month with an Admin key only", async () => {
    const member = await owner();
    const deps = { fetch: vendorFetch(ADMIN_KEY), storage: memoryBucket(), now: NOW, secretKey };
    expect(await bills.connectVendor(member, "anthropic", "sk-ant-api03-0123456789abcdef", "", deps)).toEqual({ ok: false, problem: "key" });
    expect(await bills.connectVendor(member, "anthropic", ADMIN_KEY, "team_abc123", deps)).toEqual({ ok: false, problem: "team" });
    expect(await bills.connectVendor(member, "anthropic", ADMIN_KEY, "", deps)).toEqual({ ok: true, kept: 0 });
    const [connection] = await bills.vendorConnections(member.store.id);
    // 41,280.5 cents is $412.81.
    expect(connection).toMatchObject({ vendor: "anthropic", spend: { currency: "USD", spentMinor: 41281, usageMinor: 41281, from: "2026-12-01", until: "2027-01-01" } });
    expect(asked.some((url) => url.startsWith("https://api.anthropic.com/v1/organizations/analytics/cost?starting_at=2026-12-01T00%3A00%3A00Z"))).toBe(true);
  });

  it("adds an expense from a receipt once, which loses only its tie when the expense goes", async () => {
    const member = await owner();
    const storeId = member.store.id;
    const [doc] = await db().execute<Row>(sql`
      insert into commerce.books_inbox (store_id, provider_id, from_address, subject, received_at, file_path, file_name, content_type, size_bytes, sha256)
      values (${storeId}::uuid, ${`figma-${run}`}, 'Figma <billing@figma.com>', 'Figma receipt', now(), ${`${storeId}/inbox/figma.pdf`}, 'figma.pdf', 'application/pdf', 40,
              ${createHash("sha256").update(`figma-${run}`).digest("hex")}) returning id`);
    const input = { day: "2026-12-08", amountMinor: 16_500, category: "software" as const, payee: "Figma", note: null };
    const added = await receipts.addExpenseFromReceipt(member, String(doc.id), input, "NOK");
    expect(added.ok).toBe(true);
    expect((await receipts.addExpenseFromReceipt(member, String(doc.id), input, "NOK")).ok).toBe(false);
    const [other] = await db().execute<Row>(sql`select id from commerce.stores where slug <> ${member.store.slug} limit 1`);
    expect((await receipts.addExpenseFromReceipt({ ...member, store: { ...member.store, id: String(other.id) } } as Membership, String(doc.id), input, "NOK")).ok).toBe(false);

    const [tied] = await receipts.expenseReceipts(storeId, "Europe/Oslo");
    expect(tied).toMatchObject({ id: String(doc.id), expenseId: added.ok ? added.id : null, source: "email" });
    const places = await receipts.receiptsOf(member.store, [], [{ id: added.ok ? added.id : "", bankLineId: null }]);
    expect(places.byExpense.get(added.ok ? added.id : "")?.id).toBe(String(doc.id));

    await db().execute(sql`delete from commerce.expenses where store_id = ${storeId}::uuid and id = ${added.ok ? added.id : null}::uuid`);
    const [after] = await db().execute<Row>(sql`select status, expense_id from commerce.books_inbox where id = ${String(doc.id)}::uuid`);
    expect(after).toEqual({ status: "waiting", expense_id: null });
  });
});
