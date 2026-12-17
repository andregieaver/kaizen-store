import "server-only";

import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { todayIn } from "@/lib/analytics-period";
import {
  onlyChosen,
  planTripletexInvoices,
  previewRows,
  readTripletexInvoice,
  summarisePlan,
  TRIPLETEX_INVOICE_FIELDS,
  type HereClient,
  type HereInvoice,
  type InvoicesPeriod,
  type PlanSummary,
  type PreviewRow,
  type TripletexInvoicePlan,
  type TxInvoice,
  withinPeriod,
} from "@/lib/tripletex-invoices";

import { audit, type Membership } from "./auth";
import { log } from "./log";
import { getTripletexConnection, tripletexCredential } from "./tripletex";
import { listAll, openSession, type TripletexDeps, type TripletexSession } from "./tripletex-client";
import { adoptTripletexCustomers } from "./tripletex-sync";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * Invoices brought in from Tripletex into Work (D494): the owner's preview and import on the Tripletex page. Tripletex's invoice list is
 * read for the period the owner chose (D1044) with each invoice's customer, lines and postings (`GET /invoice`, a page of 100 at a time),
 * planned against the store's Work clients and invoices by `planTripletexInvoices()`, and written in one transaction that says it is
 * importing (the Work rules let only such a transaction make imported invoices, `work_imported_invoices`), so nothing of a failed run
 * stays. The preview writes nothing and lists every invoice of the period; the import writes only the invoices the owner ticked (with the
 * credit notes that credit them, `onlyChosen()`). Nothing is sent to Tripletex but the reads; the clients found or made are linked to
 * their Tripletex cards afterwards, so the sync uses the same cards.
 */

/** Tripletex's list stops here; more than this asks the owner for a later first day. */
const MOST = 5000;

export type TripletexInvoicesProblem = "connection" | "work" | "session" | "read" | "too_many" | "none_chosen";

export type TripletexInvoicesRead =
  | { ok: true; plan: TripletexInvoicePlan; summary: PlanSummary; rows: PreviewRow[] }
  | { ok: false; problem: TripletexInvoicesProblem };

export type TripletexImportResult =
  | { ok: true; summary: PlanSummary; made: { invoices: number; clients: number; payments: number; numbered: number; merged: number; linked: number } }
  | { ok: false; problem: TripletexInvoicesProblem };

const dayAfter = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** Every invoice Tripletex has dated from `from` to `to`, both days in, read into plain shapes (one that cannot be read is logged and left out). */
async function readInvoices(session: TripletexSession, storeId: string, from: string, to: string): Promise<{ ok: true; invoices: TxInvoice[] } | { ok: false; problem: "read" | "too_many" }> {
  // Tripletex's last day is not included [spec]: the day after the owner's.
  const read = await listAll<unknown>(session, "/invoice", { invoiceDateFrom: from, invoiceDateTo: dayAfter(to), fields: TRIPLETEX_INVOICE_FIELDS }, MOST, 100);
  if (!read.ok) {
    log("warn", "tripletex.invoices_read", { storeId, key: read.failure.key });
    return { ok: false, problem: "read" };
  }
  if (read.value.length >= MOST) return { ok: false, problem: "too_many" };
  const invoices = read.value.map(readTripletexInvoice);
  const unread = invoices.filter((i) => i === null).length;
  if (unread > 0) log("warn", "tripletex.invoices_unread", { storeId, unread, read: invoices.length });
  return { ok: true, invoices: invoices.filter((i): i is TxInvoice => i !== null) };
}

/** The store's Work clients and invoices, as the plan compares them. */
async function hereOf(storeId: string): Promise<{ clients: HereClient[]; here: HereInvoice[] }> {
  const clients = await typedRows(
    z.object({
      id: col.uuid,
      name: col.text,
      legal_name: col.textOrNull,
      organisation_number: col.textOrNull,
      billing_email: col.textOrNull,
      phone: col.textOrNull,
      has_address: col.bool,
      locale: col.textOrNull,
      vat_treatment: col.text,
    }),
    sql`
      select id, name, legal_name, organisation_number, billing_email, phone, locale, vat_treatment,
             coalesce(nullif(trim(billing_address ->> 'line1'), ''), nullif(trim(billing_address ->> 'city'), '')) is not null as has_address
        from commerce.work_clients where store_id = ${storeId}::uuid`,
  );
  const invoices = await typedRows(
    z.object({
      id: col.uuid,
      client_id: col.uuid,
      imported: col.bool,
      legacy_number: col.textOrNull,
      document_number: col.textOrNull,
      status: z.enum(["draft", "sent", "paid", "void", "lost"]),
      issued_on: col.textOrNull,
      currency: col.currency,
      total_minor: col.minor,
      paid_minor: col.minor,
      lines: col.int,
      from_tripletex: col.bool,
      removable: col.bool,
    }),
    sql`
      select i.id, i.client_id, i.imported, i.legacy_number, i.document_number, i.status, i.issued_on::text, i.currency, i.total_minor,
             coalesce((select sum(p.amount_minor) from commerce.work_invoice_payments p where p.store_id = i.store_id and p.invoice_id = i.id), 0)::bigint as paid_minor,
             (select count(*) from commerce.work_invoice_lines l where l.store_id = i.store_id and l.invoice_id = i.id)::int as lines,
             exists (select 1 from commerce.work_events e where e.store_id = i.store_id and e.entity_type = 'invoice' and e.entity_id = i.id
                       and e.type = 'invoice.imported' and e.data ->> 'import' = 'tripletex') as from_tripletex,
             -- What the guard lets an import take back (D495): no payment, no credit note, no time on its lines.
             (i.imported
              and not exists (select 1 from commerce.work_invoice_payments p where p.store_id = i.store_id and p.invoice_id = i.id)
              and not exists (select 1 from commerce.work_credit_notes c where c.store_id = i.store_id and c.invoice_id = i.id)
              and not exists (select 1 from commerce.work_time_entries t join commerce.work_invoice_lines l on l.store_id = t.store_id and l.id = t.invoice_line_id
                               where l.store_id = i.store_id and l.invoice_id = i.id)) as removable
        from commerce.work_invoices i where i.store_id = ${storeId}::uuid`,
  );
  return {
    clients: clients.map((c) => ({
      id: c.id,
      name: c.name,
      legalName: c.legal_name,
      organisationNumber: c.organisation_number,
      billingEmail: c.billing_email,
      phone: c.phone,
      hasAddress: c.has_address,
      locale: c.locale,
      vatTreatment: c.vat_treatment,
    })),
    here: invoices.map((i) => ({
      id: i.id,
      clientId: i.client_id,
      imported: i.imported,
      legacyNumber: i.legacy_number,
      documentNumber: i.document_number,
      status: i.status,
      issuedOn: i.issued_on,
      currency: i.currency,
      totalMinor: i.total_minor,
      paidMinor: i.paid_minor,
      lines: i.lines,
      fromTripletex: i.from_tripletex,
      removable: i.removable,
    })),
  };
}

/** The store as the plan needs it: Work on, its country and time zone, and the countries known. */
async function storeFacts(storeId: string): Promise<{ work: boolean; country: string; timeZone: string; countries: Set<string> } | null> {
  const store = await typedRow(
    z.object({ work: col.bool, country: col.textOrNull, time_zone: col.text }),
    sql`select 'work' = any (modules) as work, country::text, time_zone from commerce.stores where id = ${storeId}::uuid`,
  );
  if (!store) return null;
  const countries = await typedRows(z.object({ code: col.text }), sql`select code::text from commerce.countries`);
  return { work: store.work, country: store.country ?? "NO", timeZone: store.time_zone, countries: new Set(countries.map((c) => c.code)) };
}

/**
 * Reads Tripletex from the period's first day to today and plans the period's invoices (`withinPeriod()`): the preview (every one of them,
 * `chosen` null), and the first half of the import (only those chosen, with their credit notes). A last day after today is today.
 */
async function readAndPlan(
  storeId: string,
  period: InvoicesPeriod,
  chosen: ReadonlySet<number> | null,
  deps: TripletexDeps,
): Promise<{ ok: true; plan: TripletexInvoicePlan; invoices: TxInvoice[]; session: TripletexSession } | { ok: false; problem: TripletexInvoicesProblem }> {
  const connection = await getTripletexConnection(storeId);
  const credential = connection && connection.state !== "auth_failed" ? await tripletexCredential(storeId) : null;
  if (!connection || !credential) return { ok: false, problem: "connection" };
  const store = await storeFacts(storeId);
  if (!store?.work) return { ok: false, problem: "work" };
  const opened = await openSession(credential, deps);
  if (!opened.ok) {
    log("warn", "tripletex.invoices_session", { storeId, key: opened.failure.key });
    return { ok: false, problem: "session" };
  }
  const today = todayIn((deps.now ?? (() => new Date()))(), store.timeZone);
  // Read to today, so a credit note made after the period still finds its invoice; only the period's invoices are listed or written.
  const read = await readInvoices(opened.session, storeId, period.from, today);
  if (!read.ok) return read;
  const ofPeriod = withinPeriod(read.invoices, period.to < today ? period.to : today);
  const invoices = chosen ? onlyChosen(ofPeriod, chosen) : ofPeriod;
  const { clients, here } = await hereOf(storeId);
  const plan = planTripletexInvoices({
    storeId,
    companyId: connection.company.id,
    invoices,
    clients,
    here,
    storeCountry: store.country,
    countries: store.countries,
    today,
  });
  return { ok: true, plan, invoices, session: opened.session };
}

/** What would come in for the period (the dry run: an owner's look before choosing and pressing Bring in; nothing is written). */
export async function previewTripletexInvoices(member: Membership, period: InvoicesPeriod, deps: TripletexDeps = {}): Promise<TripletexInvoicesRead> {
  const planned = await readAndPlan(member.store.id, period, null, deps);
  if (!planned.ok) return planned;
  return { ok: true, plan: planned.plan, summary: summarisePlan(planned.plan), rows: previewRows(planned.invoices, planned.plan) };
}

const values = (rows: SQL[]) => sql.join(rows, sql`, `);

/**
 * Brings the chosen invoices in (D1044): reads the period and plans again for only those (so what is written is what Tripletex and the
 * store say now), then writes the plan in one transaction that says it is importing, under the store's lock, and links the clients to
 * their Tripletex cards. A second press adds nothing: every row has the id the plan gives it, and an invoice brought in is one already
 * here the next time. An invoice chosen that is not in the period is not read, so it is never written.
 */
export async function importTripletexInvoices(
  member: Membership,
  period: InvoicesPeriod,
  chosen: readonly number[],
  deps: TripletexDeps = {},
): Promise<TripletexImportResult> {
  const storeId = member.store.id;
  const accountId = member.account.id;
  if (chosen.length === 0) return { ok: false, problem: "none_chosen" };
  const planned = await readAndPlan(storeId, period, new Set(chosen), deps);
  if (!planned.ok) return planned;
  const { plan } = planned;

  const made = await db().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`tripletex-invoices:${storeId}`}))`);
    await tx.execute(sql`select set_config('commerce.work_importing', 'on', true)`);

    let clients = 0;
    if (plan.clients.length > 0) {
      const rows = await tx.execute(sql`
        insert into commerce.work_clients (id, store_id, name, organisation_number, country, billing_address, billing_email, phone, locale, currency,
          payment_days, business, vat_treatment, sort_order)
        select v.id, ${storeId}::uuid, v.name, v.org, v.country, v.address, v.email, v.phone, v.locale, v.currency, v.days, v.business, v.vat,
               coalesce((select max(sort_order) from commerce.work_clients where store_id = ${storeId}::uuid), -1) + v.n
          from (values ${values(
            plan.clients.map(
              (c, n) =>
                sql`(${c.id}::uuid, ${c.name}, ${c.organisationNumber}, ${c.country}::char(2), ${JSON.stringify(c.address)}::jsonb, ${c.billingEmail}, ${c.phone},
                     ${c.locale}, ${c.currency}::char(3), ${c.paymentDays}::int, ${c.business}::boolean, ${c.vatTreatment}, ${n + 1}::int)`,
            ),
          )}) as v(id, name, org, country, address, email, phone, locale, currency, days, business, vat, n)
        on conflict (id) do nothing
        returning id
      `);
      clients = rows.length;
      for (const row of rows) await tx.execute(sql`select commerce.work_event(${storeId}::uuid, 'client', ${String(row.id)}::uuid, 'client.created', ${JSON.stringify({ source: "tripletex" })}::jsonb, ${accountId}::uuid)`);
    }

    // A found client gets what it lacks, never more: each field only while it is still empty.
    for (const f of plan.fills) {
      await tx.execute(sql`
        update commerce.work_clients set
          organisation_number = coalesce(nullif(trim(organisation_number), ''), ${f.organisationNumber ?? null}),
          billing_email = coalesce(nullif(trim(billing_email), ''), ${f.billingEmail ?? null}),
          phone = coalesce(nullif(trim(phone), ''), ${f.phone ?? null}),
          billing_address = case
            when ${f.address ? JSON.stringify(f.address) : null}::jsonb is not null
             and coalesce(nullif(trim(billing_address ->> 'line1'), ''), nullif(trim(billing_address ->> 'city'), '')) is null
            then ${f.address ? JSON.stringify(f.address) : null}::jsonb else billing_address end,
          updated_at = now()
        where store_id = ${storeId}::uuid and id = ${f.clientId}::uuid
      `);
    }

    let invoices = 0;
    for (const i of plan.invoices) {
      const legacy = i.number === "Imported" ? null : i.number;
      const inserted = await tx.execute(sql`
        insert into commerce.work_invoices (id, store_id, client_id, status, series, number, document_number, imported, legacy_number, issued_on, due_on,
          sent_at, currency, locale, payment_days, notes, subtotal_minor, vat_minor, total_minor, vat_notes, seller, buyer, created_by)
        select ${i.id}::uuid, s.id, c.id, ${i.status}, 'work_invoice', null, ${i.number}, true, ${legacy}, ${i.issuedOn}::date, ${i.dueOn}::date,
               ((${i.issuedOn}::date + time '12:00') at time zone s.time_zone), ${i.currency}::char(3), coalesce(c.locale, 'nb-NO'), ${i.paymentDays}::int, ${i.notes},
               ${i.subtotalMinor}::bigint, ${i.vatMinor}::bigint, ${i.totalMinor}::bigint, ${JSON.stringify(i.vatNotes)}::jsonb,
               jsonb_build_object(
                 'legal_name', s.legal_name, 'organisation_number', s.organisation_number,
                 'vat_registered', coalesce(ws.vat_registered, true),
                 'vat_number', case when coalesce(ws.vat_registered, true) then ws.vat_number end,
                 'address', s.postal_address, 'country', s.country, 'email', s.contact_email,
                 'bank_account', ws.bank_account, 'bic', ws.bic, 'payment_note', ws.payment_note,
                 'invoice_footer', ws.invoice_footer, 'late_payment_note', ws.late_payment_note),
               jsonb_build_object('name', coalesce(nullif(trim(c.legal_name), ''), c.name), 'client_name', c.name,
                 'organisation_number', c.organisation_number, 'vat_number', c.vat_number, 'address', c.billing_address,
                 'country', c.country, 'email', c.billing_email, 'contact_name', c.contact_name, 'business', c.business,
                 'vat_treatment', c.vat_treatment),
               ${accountId}::uuid
          from commerce.stores s
          join commerce.work_clients c on c.store_id = s.id and c.id = ${i.clientId}::uuid
          left join commerce.work_settings ws on ws.store_id = s.id
         where s.id = ${storeId}::uuid
        on conflict do nothing
        returning id
      `);
      if (inserted.length === 0) continue;
      invoices += 1;
      await tx.execute(sql`
        insert into commerce.work_invoice_lines (id, store_id, invoice_id, position, description, unit, quantity_hundredths, unit_price_minor, discount_bp,
          vat_category, vat_rate, excl_minor, vat_minor, incl_minor, quantity_manual)
        values ${values(
          i.lines.map(
            (l) =>
              sql`(${l.id}::uuid, ${storeId}::uuid, ${i.id}::uuid, ${l.position}::int, ${l.description}, ${l.unit}, ${l.quantityHundredths}::int, ${l.unitPriceMinor}::bigint,
                   ${l.discountBp}::int, ${l.vatCategory}, ${l.vatRate}::numeric, ${l.exclMinor}::bigint, ${l.vatMinor}::bigint, ${l.inclMinor}::bigint, true)`,
          ),
        )}
        on conflict do nothing
      `);
      await tx.execute(sql`
        select commerce.work_event(${storeId}::uuid, 'invoice', ${i.id}::uuid, 'invoice.imported',
          ${JSON.stringify({ import: "tripletex", tripletex_invoice_id: i.theirId, legacy_number: legacy, status: i.status, total_minor: i.totalMinor, currency: i.currency })}::jsonb, ${accountId}::uuid)
      `);
    }

    // The same invoice here twice (D495): the copy brought in from Tripletex is taken back, and Life's takes its number below.
    let merged = 0;
    for (const m of plan.merges) {
      const dropped = await tx.execute(sql`
        delete from commerce.work_invoices where store_id = ${storeId}::uuid and id = ${m.dropId}::uuid and imported and legacy_number = ${m.number}
        returning id`);
      if (dropped.length === 0) continue;
      merged += 1;
      await tx.execute(sql`
        select commerce.work_event(${storeId}::uuid, 'invoice', ${m.keepId}::uuid, 'invoice.merged',
          ${JSON.stringify({ import: "tripletex", tripletex_invoice_id: m.theirId, legacy_number: m.number, removed_copy: m.dropId })}::jsonb, ${accountId}::uuid)
      `);
    }

    // One of Life's without a number takes Tripletex's, when no other invoice here has it.
    let numbered = 0;
    const numbering = [...plan.matched.filter((x) => x.giveNumber).map((x) => ({ invoiceId: x.invoiceId, theirId: x.theirId, giveNumber: x.giveNumber })), ...plan.merges.map((x) => ({ invoiceId: x.keepId, theirId: x.theirId, giveNumber: x.number }))];
    for (const m of numbering) {
      const rows = await tx.execute(sql`
        update commerce.work_invoices i set legacy_number = ${m.giveNumber}, document_number = ${m.giveNumber}
         where i.store_id = ${storeId}::uuid and i.id = ${m.invoiceId}::uuid and i.imported and i.legacy_number is null
           and not exists (select 1 from commerce.work_invoices o where o.store_id = i.store_id and o.id <> i.id
                            and (o.legacy_number = ${m.giveNumber} or (o.document_number = ${m.giveNumber} and (not o.imported or o.legacy_number is not null))))
        returning i.id
      `);
      if (rows.length === 0) continue;
      numbered += 1;
      await tx.execute(sql`
        select commerce.work_event(${storeId}::uuid, 'invoice', ${m.invoiceId}::uuid, 'invoice.numbered',
          ${JSON.stringify({ import: "tripletex", tripletex_invoice_id: m.theirId, legacy_number: m.giveNumber })}::jsonb, ${accountId}::uuid)
      `);
    }

    // The money Tripletex has: one payment row each, so the invoice's status follows it.
    const payments = [
      ...plan.invoices.filter((i) => i.payment && i.status === "sent").map((i) => ({ invoiceId: i.id, payment: i.payment! })),
      ...plan.matched.filter((m) => m.payment).map((m) => ({ invoiceId: m.invoiceId, payment: m.payment! })),
      ...plan.merges.filter((m) => m.payment).map((m) => ({ invoiceId: m.keepId, payment: m.payment! })),
    ];
    let paid = 0;
    if (payments.length > 0) {
      const rows = await tx.execute(sql`
        insert into commerce.work_invoice_payments (id, store_id, invoice_id, amount_minor, currency, received_on, method, reference, recorded_by)
        select v.id, ${storeId}::uuid, v.invoice_id, v.amount, v.currency, v.received_on, 'other', 'Tripletex', ${accountId}::uuid
          from (values ${values(
            payments.map((p) => sql`(${p.payment.id}::uuid, ${p.invoiceId}::uuid, ${p.payment.amountMinor}::bigint, ${p.payment.currency}::char(3), ${p.payment.receivedOn}::date)`),
          )}) as v(id, invoice_id, amount, currency, received_on)
          join commerce.work_invoices i on i.store_id = ${storeId}::uuid and i.id = v.invoice_id and i.status = 'sent'
        on conflict do nothing
        returning id
      `);
      paid = rows.length;
    }
    return { invoices, clients, payments: paid, numbered, merged };
  });

  // The clients' Tripletex cards: after the clients are filled in, so the card remembered is the one the sync would send.
  let linked = 0;
  try {
    linked = await adoptTripletexCustomers(storeId, planned.session, plan.links);
  } catch (error) {
    log("warn", "tripletex.invoices_link", { storeId }, error);
  }
  log("info", "tripletex.invoices_imported", { storeId, ...made, linked, skipped: plan.skipped.length });
  await audit(accountId, storeId, "integration.tripletex_invoices_imported", { from: period.from, to: period.to, chosen: chosen.length, ...made, linked, skipped: plan.skipped.length });
  return { ok: true, summary: summarisePlan(plan), made: { ...made, linked } };
}
