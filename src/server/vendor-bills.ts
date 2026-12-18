import "server-only";

import { createHash, randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { voucherTypeOf } from "@/lib/purchases";
import { decryptSecret, encryptSecret, secretHint } from "@/lib/secret-box";
import {
  anthropicCostPage,
  anthropicSpendOf,
  INVOICES_PER_RUN,
  isVendor,
  isVercelTeam,
  keyProblem,
  monthOf,
  problemOfStatus,
  VENDOR_EVERY_HOURS,
  vercelInvoiceOf,
  vercelInvoicePage,
  vercelSpendOf,
  type Spend,
  type Vendor,
  type VendorProblem,
  type VercelInvoice,
} from "@/lib/vendor-bills";

import { audit, type Membership } from "./auth";
import { jobReport } from "./cache-events";
import { documentStorage, type DocumentStorage } from "./invoice-storage";
import { log } from "./log";
import { owned } from "./owned";
import { VOUCHER_BYTES } from "./purchases";
import { safeFetch } from "./replicate-fetch";
import { col, typedRow, typedRows } from "./typed-rows";
import { encryptionKey } from "@/server/encryption-key";

/**
 * Vendors connected to a store's Expenses (D957): the only code that keeps their keys (`commerce.expense_connections`, in the secret box) and
 * the only code that asks Vercel and Anthropic for a store's bills. Vercel's paid invoices are kept in the books' inbox (`source = 'vercel'`,
 * D504's table), each once by its id, its PDF in the private documents bucket, so Expenses shows each on its payment and Books can take it as
 * a voucher; Vercel's and Anthropic's spend so far this period is kept on the connection, in their own currency. The hosts are constants,
 * a request has a timeout, a key is sent only to its own vendor and never logged, and a vendor's refusal is kept on the connection (`problem`)
 * for the owner to see, never thrown. The five-minute dispatcher reads each connection every `VENDOR_EVERY_HOURS` (`syncVendorBills()`).
 */

const VERCEL = "https://api.vercel.com";
const ANTHROPIC = "https://api.anthropic.com";
const ANTHROPIC_VERSION = "2026-10-21";
const ANTHROPIC_BETA = "analytics-usage-cost-2026-08-24";
const TIMEOUT_MS = 15_000;
/** Pages of Vercel's invoices read at most (50 a page): enough for every invoice a team has had. */
const MAX_PAGES = 10;

/** A request to a vendor's API: replaced in tests. */
export type VendorFetch = (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<Response>;
/** An invoice's PDF from the address the vendor gave: replaced in tests. Null when it could not be had. */
export type Download = (url: string) => Promise<Uint8Array | null>;

export type VendorDeps = { fetch?: VendorFetch; download?: Download; storage?: DocumentStorage | null; now?: Date; secretKey?: Buffer | null };

const realFetch: VendorFetch = (url, init) => fetch(url, { ...init, cache: "no-store" });

/** A PDF through the guarded fetch (public addresses only, redirects checked, a size cap). */
const realDownload: Download = async (url) => {
  const got = await safeFetch(url, { maxBytes: VOUCHER_BYTES, timeoutMs: 30_000, accept: "application/pdf" });
  return got.ok ? got.bytes : null;
};

const secretKeyOf = (deps: VendorDeps) => (deps.secretKey === undefined ? encryptionKey() : deps.secretKey);

/** A vendor's answer: its JSON or text, or the problem its status says. Throws only when the vendor cannot be reached at all. */
async function ask(deps: VendorDeps, url: string, headers: Record<string, string>, as: "json" | "text"): Promise<{ ok: true; body: unknown } | { ok: false; problem: VendorProblem; status: number }> {
  const go = deps.fetch ?? realFetch;
  let response: Response;
  try {
    response = await go(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    return { ok: false, problem: "unavailable", status: 0 };
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    return { ok: false, problem: problemOfStatus(response.status), status: response.status };
  }
  try {
    return { ok: true, body: as === "json" ? await response.json() : await response.text() };
  } catch {
    return { ok: false, problem: "unavailable", status: response.status };
  }
}

const vercelHeaders = (key: string) => ({ Authorization: `Bearer ${key}`, Accept: "application/json" });
const anthropicHeaders = (key: string) => ({ "x-api-key": key, "anthropic-version": ANTHROPIC_VERSION, "anthropic-beta": ANTHROPIC_BETA, Accept: "application/json" });

const teamQuery = (teamId: string | null) => (teamId ? `teamId=${encodeURIComponent(teamId)}` : "");
const joinQuery = (...parts: string[]) => parts.filter(Boolean).join("&");

/** Every paid invoice of the team Vercel lists, newest first, up to `MAX_PAGES` pages. */
async function vercelInvoices(deps: VendorDeps, key: string, teamId: string | null): Promise<{ ok: true; invoices: VercelInvoice[] } | { ok: false; problem: VendorProblem }> {
  const invoices: VercelInvoice[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const query = joinQuery(teamQuery(teamId), "status=paid", "limit=50", cursor ? `cursor=${encodeURIComponent(cursor)}` : "");
    const answer = await ask(deps, `${VERCEL}/v1/invoices?${query}`, vercelHeaders(key), "json");
    if (!answer.ok) return answer;
    const read = vercelInvoicePage(answer.body);
    if (!read) return { ok: false, problem: "unavailable" };
    invoices.push(...read.invoices);
    if (!read.next || read.next === cursor) break;
    cursor = read.next;
  }
  return { ok: true, invoices };
}

/** Vercel's spend this billing period: its charges from 35 days back to tomorrow. Null spend when the team has none. */
async function vercelSpend(deps: VendorDeps, key: string, teamId: string | null, now: Date): Promise<{ ok: true; spend: Spend | null } | { ok: false; problem: VendorProblem }> {
  const day = (offset: number) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset)).toISOString();
  const query = joinQuery(teamQuery(teamId), `from=${encodeURIComponent(day(-35))}`, `to=${encodeURIComponent(day(1))}`);
  const answer = await ask(deps, `${VERCEL}/v1/billing/charges?${query}`, vercelHeaders(key), "text");
  if (!answer.ok) return answer;
  return { ok: true, spend: vercelSpendOf(String(answer.body)) };
}

/** Anthropic's spend this month (UTC), every page of its cost analytics summed. */
async function anthropicSpend(deps: VendorDeps, key: string, now: Date): Promise<{ ok: true; spend: Spend } | { ok: false; problem: VendorProblem }> {
  const month = monthOf(now);
  const starting = `${month.from}T00:00:00Z`;
  const ending = now.toISOString().replace(/\.\d{3}Z$/, "Z");
  // In the month's first minutes there is nothing to read yet.
  if (Date.parse(ending) - Date.parse(starting) < 60_000) return { ok: true, spend: anthropicSpendOf([], "USD", month, ending) };
  const cents: number[] = [];
  let currency: string | null = null;
  let refreshed: string | null = null;
  let page: string | null = null;
  for (let n = 0; n < 5; n++) {
    const query = joinQuery(`starting_at=${encodeURIComponent(starting)}`, `ending_at=${encodeURIComponent(ending)}`, "limit=1000", page ? `page=${encodeURIComponent(page)}` : "");
    const answer = await ask(deps, `${ANTHROPIC}/v1/organizations/analytics/cost?${query}`, anthropicHeaders(key), "json");
    if (!answer.ok) return answer;
    const read = anthropicCostPage(answer.body);
    if (!read || (currency !== null && read.currency !== null && read.currency !== currency)) return { ok: false, problem: "unavailable" };
    cents.push(...read.cents);
    currency ??= read.currency;
    refreshed ??= read.refreshedAt;
    if (!read.next || read.next === page) break;
    page = read.next;
  }
  const through = refreshed && Date.parse(refreshed) < Date.parse(ending) ? new Date(refreshed).toISOString() : new Date(ending).toISOString();
  return { ok: true, spend: anthropicSpendOf(cents, currency ?? "USD", month, through) };
}

/** A connection as Expenses shows it: never the key. */
export type ConnectionView = {
  vendor: Vendor;
  hint: string;
  teamId: string | null;
  syncedAt: string | null;
  invoicesKept: number;
  spend: Spend | null;
  problem: VendorProblem | null;
};

const CONNECTION = z.object({
  vendor: col.text,
  secret_hint: col.text,
  team_id: col.textOrNull,
  synced_at: col.timestampOrNull,
  invoices_kept: col.int,
  spend_minor: col.minorOrNull,
  spend_usage_minor: col.minorOrNull,
  spend_currency: z.string().nullable(),
  spend_from: col.textOrNull,
  spend_until: col.textOrNull,
  spend_through: col.timestampOrNull,
  problem: col.textOrNull,
});

/** The store's connected vendors, Vercel first. */
export async function vendorConnections(storeId: string): Promise<ConnectionView[]> {
  const rows = await typedRows(
    CONNECTION,
    sql`select vendor, secret_hint, team_id, synced_at, invoices_kept, spend_minor, spend_usage_minor, spend_currency, spend_from::text, spend_until::text,
               spend_through, problem
          from commerce.expense_connections where ${owned(storeId)} order by vendor desc`,
  );
  return rows.flatMap((r) => {
    if (!isVendor(r.vendor)) return [];
    const spend: Spend | null =
      r.spend_minor !== null && r.spend_currency && r.spend_from && r.spend_until
        ? {
            currency: r.spend_currency.trim(),
            spentMinor: r.spend_minor,
            usageMinor: r.spend_usage_minor ?? 0,
            from: r.spend_from,
            until: r.spend_until,
            through: r.spend_through ?? r.synced_at ?? new Date().toISOString(),
          }
        : null;
    const problem = r.problem === "key" || r.problem === "access" || r.problem === "unavailable" ? r.problem : null;
    return [{ vendor: r.vendor, hint: r.secret_hint, teamId: r.team_id, syncedAt: r.synced_at, invoicesKept: r.invoices_kept, spend, problem }];
  });
}

/** Why a key was not saved: its shape, the vendor's answer, a team to choose (a key that reaches several), or no secret box on this server. */
export type ConnectProblem = "key" | "team" | "teams" | VendorProblem | "no_key";

/** The team a Vercel key is for: the one given, else the only team it reaches, else its own account (no team). */
async function vercelTeamOf(deps: VendorDeps, key: string, given: string | null): Promise<{ ok: true; teamId: string | null } | { ok: false; problem: ConnectProblem }> {
  if (given) return { ok: true, teamId: given };
  const answer = await ask(deps, `${VERCEL}/v2/teams?limit=20`, vercelHeaders(key), "json");
  if (!answer.ok) return { ok: false, problem: answer.problem };
  const teams = z
    .object({ teams: z.array(z.object({ id: z.string() }).loose()) })
    .loose()
    .safeParse(answer.body);
  if (!teams.success) return { ok: false, problem: "unavailable" };
  const ids = teams.data.teams.map((t) => t.id).filter(isVercelTeam);
  if (ids.length > 1) return { ok: false, problem: "teams" };
  return { ok: true, teamId: ids[0] ?? null };
}

/**
 * Connects a vendor with the owner's key, or replaces its key: the key is tried first (Vercel's invoices, Anthropic's cost), kept only when
 * the vendor accepts it, then read at once (`syncConnection()`, a few invoices; the dispatcher keeps the rest). Audited without the key.
 */
export async function connectVendor(member: Membership, vendor: Vendor, rawKey: string, rawTeam: string, deps: VendorDeps = {}): Promise<{ ok: true; kept: number } | { ok: false; problem: ConnectProblem }> {
  const key = rawKey.trim();
  if (keyProblem(vendor, key)) return { ok: false, problem: "key" };
  const given = rawTeam.trim() || null;
  if (given && (vendor !== "vercel" || !isVercelTeam(given))) return { ok: false, problem: "team" };
  const box = secretKeyOf(deps);
  if (!box) return { ok: false, problem: "no_key" };
  const now = deps.now ?? new Date();
  let teamId: string | null = null;
  if (vendor === "vercel") {
    const team = await vercelTeamOf(deps, key, given);
    if (!team.ok) return team;
    teamId = team.teamId;
    const tried = await ask(deps, `${VERCEL}/v1/invoices?${joinQuery(teamQuery(teamId), "limit=1")}`, vercelHeaders(key), "json");
    if (!tried.ok) return { ok: false, problem: tried.problem };
  } else {
    const tried = await anthropicSpend(deps, key, now);
    if (!tried.ok) return { ok: false, problem: tried.problem };
  }
  const storeId = member.store.id;
  await db().execute(sql`
    insert into commerce.expense_connections (store_id, vendor, secret_encrypted, secret_hint, team_id, due_at, created_by)
    values (${storeId}::uuid, ${vendor}, ${encryptSecret(key, box)}, ${secretHint(key)}, ${teamId}, now(), ${member.account.id}::uuid)
    on conflict (store_id, vendor) do update
      set secret_encrypted = excluded.secret_encrypted, secret_hint = excluded.secret_hint, team_id = excluded.team_id, due_at = now(),
          problem = null, problem_at = null, updated_at = now()`);
  await audit(member.account.id, storeId, "expenses.vendor_connected", { vendor, team: teamId !== null });
  const read = await syncConnection(storeId, vendor, deps, 3);
  return { ok: true, kept: read.kept };
}

/** Disconnects a vendor: its key is gone; the invoices it fetched stay with their payments. Audited. */
export async function disconnectVendor(member: Membership, vendor: Vendor): Promise<boolean> {
  const gone = await typedRow(
    z.object({ vendor: col.text }),
    sql`delete from commerce.expense_connections where ${owned(member.store.id)} and vendor = ${vendor} returning vendor`,
  );
  if (!gone) return false;
  await audit(member.account.id, member.store.id, "expenses.vendor_disconnected", { vendor });
  return true;
}

/**
 * Keeps one Vercel invoice's PDF in the store's inbox: its file once in the bucket, its row once by its id. A file the inbox already has (the
 * same PDF forwarded by mail) is marked as this invoice instead. False when its PDF could not be had (not finalized, too big, not a PDF).
 */
async function keepVercelInvoice(storeId: string, invoice: VercelInvoice, key: string, teamId: string | null, deps: VendorDeps, storage: DocumentStorage): Promise<boolean> {
  let pdfUrl = invoice.pdfUrl;
  if (!pdfUrl) {
    const answer = await ask(deps, `${VERCEL}/v1/invoices/${encodeURIComponent(invoice.id)}?${teamQuery(teamId)}`, vercelHeaders(key), "json");
    pdfUrl = answer.ok ? (vercelInvoiceOf(answer.body)?.pdfUrl ?? null) : null;
  }
  if (!pdfUrl) return false;
  const bytes = await (deps.download ?? realDownload)(pdfUrl);
  const type = bytes && bytes.length <= VOUCHER_BYTES ? voucherTypeOf(bytes) : null;
  if (!bytes || type?.contentType !== "application/pdf") return false;
  const externalId = `vercel:${invoice.id}`;
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const facts = { number: invoice.number, amount: invoice.totalMinor, currency: invoice.currency };
  const same = await typedRow(
    z.object({ id: col.uuid }),
    sql`update commerce.books_inbox set source = 'vercel', external_id = ${externalId}, document_number = ${facts.number}, amount_minor = ${facts.amount},
               currency = ${facts.currency}
         where store_id = ${storeId}::uuid and sha256 = ${sha256} and external_id is null returning id`,
  );
  if (same) return true;
  const id = randomUUID();
  const path = `${storeId}/inbox/${id}.pdf`;
  if (!(await storage.upload(path, bytes, type.contentType))) throw new Error("The fetched invoice could not be kept");
  const name = `${invoice.number && /^[\w.-]{1,70}$/.test(invoice.number) ? invoice.number : invoice.id.slice(0, 70)}.pdf`;
  const inserted = await typedRow(
    z.object({ id: col.uuid }),
    sql`insert into commerce.books_inbox (id, store_id, provider_id, from_address, subject, received_at, file_path, file_name, content_type, size_bytes, sha256,
                                          source, external_id, document_number, amount_minor, currency)
        values (${id}::uuid, ${storeId}::uuid, ${invoice.id.slice(0, 200)}, 'Vercel', ${`Vercel invoice ${invoice.number ?? ""}`.trim().slice(0, 200)},
                ${invoice.at}::timestamptz, ${path}, ${name}, ${type.contentType}, ${bytes.length}, ${sha256},
                'vercel', ${externalId}, ${facts.number}, ${facts.amount}, ${facts.currency})
        on conflict do nothing returning id`,
  );
  if (!inserted) await storage.remove([path]).catch(() => false);
  return Boolean(inserted);
}

const KEPT = z.object({ external_id: col.text });

/** The Vercel invoices the store does not have yet, oldest first, of those Vercel lists. */
async function newInvoices(storeId: string, invoices: readonly VercelInvoice[]): Promise<VercelInvoice[]> {
  if (invoices.length === 0) return [];
  const ids = invoices.map((i) => `vercel:${i.id}`);
  const kept = await typedRows(
    KEPT,
    sql`select external_id from commerce.books_inbox
         where store_id = ${storeId}::uuid and external_id = any(${`{${ids.map((id) => `"${id}"`).join(",")}}`}::text[])`,
  );
  const have = new Set(kept.map((k) => k.external_id));
  return invoices.filter((i) => !have.has(`vercel:${i.id}`)).sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
}

const SECRET = z.object({ secret_encrypted: col.text, team_id: col.textOrNull });

/** Keeps a connection's reading: its spend and the invoices it kept, the problem cleared, read again in `VENDOR_EVERY_HOURS` (soon when invoices remain). */
async function keepReading(storeId: string, vendor: Vendor, spend: Spend | null | undefined, kept: number, more: boolean): Promise<void> {
  const next = more ? sql`now() + interval '5 minutes'` : sql`now() + make_interval(hours => ${VENDOR_EVERY_HOURS})`;
  const spendSet =
    spend === undefined
      ? sql``
      : spend === null
        ? sql`spend_minor = null, spend_usage_minor = null, spend_currency = null, spend_from = null, spend_until = null, spend_through = null,`
        : sql`spend_minor = ${spend.spentMinor}, spend_usage_minor = ${spend.usageMinor}, spend_currency = ${spend.currency}, spend_from = ${spend.from}::date,
              spend_until = ${spend.until}::date, spend_through = ${spend.through}::timestamptz,`;
  await db().execute(sql`
    update commerce.expense_connections
       set ${spendSet} invoices_kept = invoices_kept + ${kept}, synced_at = now(), due_at = ${next}, problem = null, problem_at = null, updated_at = now()
     where ${owned(storeId)} and vendor = ${vendor}`);
}

/** Keeps a vendor's refusal on the connection: a refused key is tried again in a day, anything else in an hour. */
async function keepProblem(storeId: string, vendor: Vendor, problem: VendorProblem): Promise<void> {
  const next = problem === "unavailable" ? sql`now() + interval '1 hour'` : sql`now() + interval '1 day'`;
  await db().execute(sql`
    update commerce.expense_connections set problem = ${problem}, problem_at = now(), due_at = ${next}, updated_at = now()
     where ${owned(storeId)} and vendor = ${vendor}`);
  log("warn", "vendor_bills.refused", { storeId, vendor, problem });
}

/**
 * Reads one connection: Vercel's new paid invoices kept (at most `limit`, oldest first; the rest on the next readings, minutes apart) and its
 * spend; Anthropic's spend. A vendor's refusal is kept on the connection. Throws only when the database or the bucket fails.
 */
export async function syncConnection(storeId: string, vendor: Vendor, deps: VendorDeps = {}, limit = INVOICES_PER_RUN): Promise<{ kept: number; more: boolean; problem: VendorProblem | null }> {
  const row = await typedRow(SECRET, sql`select secret_encrypted, team_id from commerce.expense_connections where ${owned(storeId)} and vendor = ${vendor}`);
  if (!row) return { kept: 0, more: false, problem: null };
  const box = secretKeyOf(deps);
  let key: string;
  try {
    if (!box) throw new Error("no key");
    key = decryptSecret(row.secret_encrypted, box);
  } catch {
    // A key this server cannot open (the settings key changed): the owner pastes it again.
    await keepProblem(storeId, vendor, "key");
    return { kept: 0, more: false, problem: "key" };
  }
  const now = deps.now ?? new Date();
  if (vendor === "anthropic") {
    const spend = await anthropicSpend(deps, key, now);
    if (!spend.ok) {
      await keepProblem(storeId, vendor, spend.problem);
      return { kept: 0, more: false, problem: spend.problem };
    }
    await keepReading(storeId, vendor, spend.spend, 0, false);
    return { kept: 0, more: false, problem: null };
  }
  const listed = await vercelInvoices(deps, key, row.team_id);
  if (!listed.ok) {
    await keepProblem(storeId, vendor, listed.problem);
    return { kept: 0, more: false, problem: listed.problem };
  }
  const storage = deps.storage === undefined ? documentStorage() : deps.storage;
  const waiting = storage ? await newInvoices(storeId, listed.invoices) : [];
  let kept = 0;
  let tried = 0;
  // An invoice whose PDF cannot be had now is passed over (tried again in `VENDOR_EVERY_HOURS`), so it never holds up the others.
  for (const invoice of waiting) {
    if (kept >= limit || tried >= limit * 2) break;
    tried += 1;
    if (await keepVercelInvoice(storeId, invoice, key, row.team_id, deps, storage!)) kept += 1;
  }
  const more = kept > 0 && tried < waiting.length;
  const spend = await vercelSpend(deps, key, row.team_id, now);
  // Spend Vercel cannot give now (its billing data is briefly unavailable) keeps the last figure; the invoices kept still count.
  await keepReading(storeId, vendor, spend.ok ? spend.spend : undefined, kept, more);
  log("info", "vendor_bills.read", { storeId, vendor, kept, waiting: waiting.length, spend: spend.ok });
  return { kept, more, problem: null };
}

/** Reads a connection now, for *Fetch now*: due again at once, then read as the dispatcher would. */
export async function syncNow(member: Membership, vendor: Vendor, deps: VendorDeps = {}): Promise<{ kept: number; problem: VendorProblem | null } | null> {
  const due = await typedRow(
    z.object({ vendor: col.text }),
    sql`update commerce.expense_connections set due_at = now() where ${owned(member.store.id)} and vendor = ${vendor} returning vendor`,
  );
  if (!due) return null;
  const read = await syncConnection(member.store.id, vendor, deps, 5);
  return { kept: read.kept, problem: read.problem };
}

const DUE = z.object({ store_id: col.uuid, vendor: col.text });

/** The dispatcher's job: the connections due (ten a run, the longest waiting first), each read. A failure is reported and the others go on. */
export async function syncVendorBills(deps: VendorDeps = {}): Promise<number> {
  const report = jobReport();
  let read = 0;
  let due: z.output<typeof DUE>[] = [];
  try {
    due = await typedRows(DUE, sql`select store_id, vendor from commerce.expense_connections where due_at <= now() order by due_at limit 10`);
  } catch (error) {
    report(error, "due");
    return 0;
  }
  for (const c of due) {
    if (!isVendor(c.vendor)) continue;
    try {
      await syncConnection(c.store_id, c.vendor, deps);
      read += 1;
    } catch (error) {
      report(error, "read");
      log("error", "vendor_bills.read_failed", { storeId: c.store_id, vendor: c.vendor }, error);
    }
  }
  return read;
}
