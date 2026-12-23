import "server-only";

import { storeZoneOf } from "@/lib/dates";
import { alertAction, checkupAction, type BriefingAction } from "@/lib/briefing-actions";
import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { countWords, fillWords } from "@/lib/admin-fill";
import { ADMIN_LANG_FACTS, adminLangOf, type AdminLang } from "@/lib/admin-lang";
import type { StaffEmailsMessages } from "@/lib/admin-messages/staff-emails.en";
import { ORDER_WORDS } from "@/lib/admin-words/order";
import { STAFF_EMAILS_WORDS } from "@/lib/admin-words/staff-emails";
import { alertsFor, type Alert } from "@/lib/analytics-alerts";
import { analyticsWordsIn } from "@/lib/analytics-words";
import type { StoreAttentionItem } from "@/lib/control-center";
import { renderEmail, type EmailBlock, type RenderedEmail } from "@/lib/email-layout";
import { emailText } from "@/lib/email-text";
import { formatMoney } from "@/lib/money";
import { dayWords } from "@/lib/payment-terms";
import { DISPUTE_STATUS_WORDS, disputeDashboardUrl, disputeNeedsResponse, disputeReasonWords, dueWords, type DisputeStatus } from "@/lib/payment-facts";
import { permissionsOf } from "@/lib/permissions";
import { siteUrl } from "@/lib/site";
import { contactLang } from "@/lib/staff-email-lang";
import {
  ALERT_KEYS,
  ALERT_LABELS,
  STAFF_ALERT_EVENTS,
  defaultRecipients,
  isStaffAlertEvent,
  localNow,
  memberMayReceive,
  recipientKey,
  recipientsFor,
  summaryChoiceProblem,
  summaryDue,
  type AlertChoices,
  type AlertMember,
  type AlertRecipient,
  type StaffAlertEvent,
  type SummaryKind,
} from "@/lib/staff-alerts";

import { alertSnapshotFor, type TargetCard } from "./analytics-insights";
import { audit } from "./auth";
import { briefingAlerts, briefingAttention, briefingFacts, briefingNote, quietPeriod } from "./briefing";
import { sendEmail, type SendOutcome } from "./email";
import { log } from "./log";
import { getOrder } from "./orders";
import { emailFooter, storeById, type EmailStore } from "./shopper-emails";
import { takeTestSlot, TESTS_PER_HOUR } from "./notifications";
import { staffSummaryFigures, type StaffSummaryFigures } from "./staff-summary";
import { uuidList } from "./sql-arrays";
import type { CheckupFinding } from "./store-checkup";
import { getStore, type Store } from "./stores";
import { jobReport } from "./cache-events";
import type { RedFlag } from "@/lib/register-facts";
import { orgNumberSql } from "./register-sql";
import { col, typedRow, typedRows } from "./typed-rows";
import { regionName } from "@/lib/markets";

type Row = Record<string, unknown>;

/**
 * Staff alerts (wave 3, D238, `docs/wave-3-notifications.md` 2.4, 2.8, 4.7 and 4.8). **The only reader and writer of `staff_alert_settings` and
 * `staff_alert_recipients`** (a scan test), and the consumer of `store_events`. Every query names the store.
 *
 * - **Who**: `alertRecipients(storeId, event)`: the members the owner chose (or the defaults while the page was never saved: owners get new orders, returns
 *   requested and low stock; a refund overdue goes to the contact address, or the owners when there is none) whose membership still lets them read what
 *   the email shows (`ALERT_NEEDS`, checked at sending through the same permission arithmetic as `memberCan()`), and the store's contact address when it
 *   is chosen. Only active, unexpired members with an address of an open store; never an address typed anywhere.
 * - **The queue**: `processStoreEvents()` (every minute) claims due events (a five-minute lease, `for update skip locked`), runs the rules first
 *   (`runRulesFor()`, `rules_done_at`) and then the alerts (`alerts_done_at`), one email per recipient with a key per event and recipient, so a retried
 *   webhook, a replayed session or a second run sends nothing more. A failure is tried again after 1, 5, 15 and 60 minutes, then every 6 hours, at most
 *   10 tries, then `failed_at` (shown on the store's Home).
 * - **What an email holds**: order and return numbers, line titles and quantities, the total charged in the order's currency, the delivery method and
 *   country, the buyer's kind, host, gift and hold flags, how many checkout questions were answered (never the answers), store figures and links into the admin. **Never** a buyer's name, email, phone, address, company
 *   name, VAT number, gift message, note, reason or token (4.8).
 * - In the recipient's own admin language (D312 A10: `accounts.admin_locale`; the contact address in the store's main language when it is
 *   Norwegian, else English), English exactly as before.
 */

const LEASE_MINUTES = 5;
/** Waits after the 1st, 2nd, 3rd and 4th failed try; every later one waits 6 hours (2.11). */
const BACKOFF_MINUTES = [1, 5, 15, 60];
const LATER_MINUTES = 360;
export const MAX_ATTEMPTS = 10;
/** Lines a new-order or return email lists at most (then "and {n} more"). */
const LINES_SHOWN = 20;

/** The words, the shopper texts' footer and the formats of a staff email in a language (D312 A10). */
const wordsOf = (lang: AdminLang): StaffEmailsMessages["alerts"] => STAFF_EMAILS_WORDS[lang].alerts;
const footerText = (lang: AdminLang) => emailText(lang);
const formatOf = (lang: AdminLang) => ADMIN_LANG_FACTS[lang].locale;

// ---------------------------------------------------------------------------
// Members, choices and recipients
// ---------------------------------------------------------------------------

type Member = AlertMember & { email: string; name: string | null; lang: AdminLang };

/** The store's members who could receive staff email: active, not expired, with an address, of an open store (none otherwise). */
async function alertMembers(storeId: string): Promise<Member[]> {
  const rows = await db().execute<Row>(sql`
    select distinct on (a.id) a.id, a.email, a.name, a.admin_locale, m.role = 'owner' as owner, m.kind, m.role_id, r.permissions
    from commerce.store_members m
    join commerce.accounts a on a.id = m.account_id and a.disabled_at is null
    join commerce.stores s on s.id = m.store_id
    left join commerce.store_roles r on r.store_id = m.store_id and r.id = m.role_id
    where m.store_id = ${storeId}::uuid and m.disabled_at is null and (m.expires_at is null or m.expires_at > now())
      and a.email <> '' and commerce.store_is_active(s.id)
    order by a.id, (m.role = 'owner') desc
  `);
  return rows.map((r) => {
    const holder = {
      role: r.owner ? ("owner" as const) : ("admin" as const),
      kind: r.kind === "collaborator" ? ("collaborator" as const) : ("staff" as const),
      permissions: r.role_id ? ((r.permissions ?? []) as string[]).map(String) : null,
    };
    return { accountId: String(r.id), email: String(r.email), name: r.name ? String(r.name) : null, owner: Boolean(r.owner), permissions: permissionsOf(holder), lang: adminLangOf(r.admin_locale ? String(r.admin_locale) : null) };
  });
}

type Settings = {
  choices: AlertChoices;
  contactEmail: string | null;
  /** The contact address is no account: the store's main language when it is Norwegian, else English. */
  contactLang: AdminLang;
  summary: SummaryKind;
  summaryWeekday: number;
  summaryHour: number;
  summaryLastPeriod: string | null;
  alertFloor: AlertFloor;
};

async function readSettings(storeId: string): Promise<Settings> {
  const [[row], recipients] = await Promise.all([
    db().execute<Row>(sql`
      select s.contact_email, (select m.default_locale from commerce.markets m where m.store_id = s.id and m.code = commerce.home_market(s.id) limit 1) as main_locale, a.configured_at, a.summary, a.summary_weekday, a.summary_hour, a.summary_last_period, a.contact_events, a.alert_floor
      from commerce.stores s left join commerce.staff_alert_settings a on a.store_id = s.id
      where s.id = ${storeId}::uuid
    `),
    db().execute<Row>(sql`select account_id, events from commerce.staff_alert_recipients where store_id = ${storeId}::uuid`),
  ]);
  const contactEmail = row?.contact_email ? String(row.contact_email).trim() || null : null;
  return {
    choices: {
      configuredAt: row?.configured_at ? new Date(String(row.configured_at)).toISOString() : null,
      recipients: recipients.map((r) => ({ accountId: String(r.account_id), events: ((r.events ?? []) as string[]).map(String) })),
      contactEvents: ((row?.contact_events ?? []) as string[]).map(String),
      hasContact: contactEmail !== null,
    },
    contactEmail,
    contactLang: contactLang(row?.main_locale ? String(row.main_locale) : null),
    summary: ((row?.summary as SummaryKind | undefined) ?? "off") as SummaryKind,
    summaryWeekday: Number(row?.summary_weekday ?? 1),
    summaryHour: Number(row?.summary_hour ?? 8),
    summaryLastPeriod: row?.summary_last_period ? String(row.summary_last_period) : null,
    alertFloor: (ALERT_FLOORS as readonly string[]).includes(String(row?.alert_floor)) ? (String(row?.alert_floor) as AlertFloor) : "warning",
  };
}

export type AlertTarget = { recipient: AlertRecipient; to: string; lang: AdminLang };

/** Who receives an event's email now, with the address each is sent to (4.7). */
export async function alertRecipients(storeId: string, event: StaffAlertEvent): Promise<AlertTarget[]> {
  const [members, settings] = await Promise.all([alertMembers(storeId), readSettings(storeId)]);
  const byId = new Map(members.map((m) => [m.accountId, m]));
  return recipientsFor(event, members, settings.choices).flatMap((recipient): AlertTarget[] => {
    if (recipient.kind === "contact") return settings.contactEmail ? [{ recipient, to: settings.contactEmail, lang: settings.contactLang }] : [];
    const member = byId.get(recipient.accountId);
    return member ? [{ recipient, to: member.email, lang: member.lang }] : [];
  });
}

export type StaffAlertsView = {
  configured: boolean;
  members: { accountId: string; name: string | null; email: string; owner: boolean; may: Record<StaffAlertEvent, boolean>; events: StaffAlertEvent[] }[];
  contact: { email: string; events: StaffAlertEvent[] } | null;
  summary: SummaryKind;
  summaryWeekday: number;
  summaryHour: number;
  alertFloor: AlertFloor;
};

/** What the staff alerts page shows (2.4): each member with the events they may receive and get now (the defaults while it was never saved). */
export async function staffAlertsView(storeId: string): Promise<StaffAlertsView> {
  const [members, settings] = await Promise.all([alertMembers(storeId), readSettings(storeId)]);
  const current = (event: StaffAlertEvent) => new Set(recipientsFor(event, members, settings.choices).map((r) => (r.kind === "contact" ? "contact" : r.accountId)));
  const byEvent = new Map(STAFF_ALERT_EVENTS.map((e) => [e, current(e)]));
  return {
    configured: settings.choices.configuredAt !== null,
    members: members.map((m) => ({
      accountId: m.accountId,
      name: m.name,
      email: m.email,
      owner: m.owner,
      may: Object.fromEntries(STAFF_ALERT_EVENTS.map((e) => [e, memberMayReceive(m, e)])) as Record<StaffAlertEvent, boolean>,
      events: STAFF_ALERT_EVENTS.filter((e) => byEvent.get(e)?.has(m.accountId)),
    })),
    contact: settings.contactEmail ? { email: settings.contactEmail, events: STAFF_ALERT_EVENTS.filter((e) => byEvent.get(e)?.has("contact")) } : null,
    summary: settings.summary,
    summaryWeekday: settings.summaryWeekday,
    summaryHour: settings.summaryHour,
    alertFloor: settings.alertFloor,
  };
}

const eventList = z.array(z.enum(STAFF_ALERT_EVENTS)).max(STAFF_ALERT_EVENTS.length).transform((list) => [...new Set(list)]);

export const staffAlertsInput = z.object({
  recipients: z.array(z.object({ accountId: z.uuid(), events: eventList })).max(500),
  contactEvents: eventList,
  summary: z.enum(["off", "daily", "weekly"]),
  summaryWeekday: z.coerce.number().int(),
  summaryHour: z.coerce.number().int(),
  /** The least severe analytics alert emailed (D348); kept as it is when left out. */
  alertFloor: z.enum(["urgent", "warning", "info"]).optional(),
});

export type SaveStaffAlertsResult = { ok: true } | { ok: false; problem: "not_owner" | "invalid" | "not_member" | "not_allowed" | "no_contact"; message: string };

/**
 * Saves the whole staff alerts page at once (2.4 point 4), for an owner only (the page asks `requireOwnerRole()`, and this asks again): each recipient must
 * be a member who may receive each of their events, the contact address's events need a contact address. From then on the choices hold, not the defaults.
 * Audited `notification.staff_saved` with how many recipients each event has, never an address.
 */
export async function saveStaffAlerts(storeId: string, input: unknown, accountId: string): Promise<SaveStaffAlertsResult> {
  const [owner] = await db().execute<Row>(sql`
    select 1 from commerce.store_members where store_id = ${storeId}::uuid and account_id = ${accountId}::uuid and role = 'owner' and disabled_at is null
      and (expires_at is null or expires_at > now())
  `);
  if (!owner) return { ok: false, problem: "not_owner", message: "Only an owner chooses who gets staff alerts." };
  const parsed = staffAlertsInput.safeParse(input);
  if (!parsed.success) return { ok: false, problem: "invalid", message: parsed.error.issues[0]?.message ?? "Check the choices and try again." };
  const data = parsed.data;
  const problem = summaryChoiceProblem({ summary: data.summary, weekday: data.summaryWeekday, hour: data.summaryHour });
  if (problem) return { ok: false, problem: "invalid", message: problem };
  const [members, settings] = await Promise.all([alertMembers(storeId), readSettings(storeId)]);
  const byId = new Map(members.map((m) => [m.accountId, m]));
  for (const r of data.recipients) {
    const member = byId.get(r.accountId);
    if (!member) return { ok: false, problem: "not_member", message: "Someone chosen is not a member of this store any more. Load the page again." };
    const refused = r.events.find((e) => !memberMayReceive(member, e));
    if (refused) return { ok: false, problem: "not_allowed", message: `${member.name ?? member.email} cannot receive ${ALERT_LABELS[refused]} emails: their role does not let them read what it shows.` };
  }
  if (data.contactEvents.length > 0 && !settings.contactEmail) return { ok: false, problem: "no_contact", message: "The store has no contact address. Add one under Company details first." };
  const chosen = data.recipients.filter((r) => r.events.length > 0);
  await db().transaction(async (tx) => {
    await tx.execute(sql`
      insert into commerce.staff_alert_settings (store_id, configured_at, summary, summary_weekday, summary_hour, contact_events, alert_floor, updated_by)
      values (${storeId}::uuid, now(), ${data.summary}, ${data.summaryWeekday}, ${data.summaryHour}, ${`{${data.contactEvents.join(",")}}`}::text[], ${data.alertFloor ?? settings.alertFloor}, ${accountId}::uuid)
      on conflict (store_id) do update set configured_at = now(), summary = excluded.summary, summary_weekday = excluded.summary_weekday,
        summary_hour = excluded.summary_hour, contact_events = excluded.contact_events, alert_floor = excluded.alert_floor, updated_by = excluded.updated_by, updated_at = now()
    `);
    await tx.execute(sql`delete from commerce.staff_alert_recipients where store_id = ${storeId}::uuid`);
    for (const r of chosen) {
      await tx.execute(sql`
        insert into commerce.staff_alert_recipients (store_id, account_id, events)
        values (${storeId}::uuid, ${r.accountId}::uuid, ${`{${r.events.join(",")}}`}::text[])
      `);
    }
  });
  const counts = Object.fromEntries(
    STAFF_ALERT_EVENTS.map((e) => [e, chosen.filter((r) => r.events.includes(e)).length + (data.contactEvents.includes(e) ? 1 : 0)]),
  );
  await audit(accountId, storeId, "notification.staff_saved", { recipients: counts, summary: data.summary });
  return { ok: true };
}

// ---------------------------------------------------------------------------
// The emails (4.8: no shopper's personal field in any of them)
// ---------------------------------------------------------------------------

const adminUrl = (slug: string, path: string) => `${siteUrl()}/admin/${slug}${path}`;
const countryName = (code: string | null | undefined, lang: AdminLang = "en") => {
  if (!code) return null;
  try {
    return regionName(code, ADMIN_LANG_FACTS[lang].tag);
  } catch {
    return code;
  }
};

/** Lines as `{quantity} × {title}`, at most 20, then "and {n} more". */
function lineRows(lines: readonly { title: string; quantity: number }[], w: StaffEmailsMessages["alerts"] = wordsOf("en")): EmailBlock[] {
  const shown = lines.slice(0, LINES_SHOWN);
  const more = lines.length - shown.length;
  return [
    { type: "lines", rows: shown.map((l) => ({ label: `${l.quantity} × ${l.title}`, value: "" })) },
    ...(more > 0 ? [{ type: "paragraph" as const, text: fillWords(w.more, { n: more }) }] : []),
  ];
}

export type NewOrderFacts = {
  number: string;
  totalMinor: number;
  /** What is left to pay at the venue (D66 `venue` or `deposit`): charged now is the total less this. 0 when the whole was charged. */
  balanceMinor?: number;
  currency: string;
  locale: string;
  lines: { title: string; quantity: number }[];
  delivery: string;
  country: string | null;
  business: boolean;
  host: string | null;
  gift: boolean;
  heldByRule: boolean;
  renewal: boolean;
  /** How many checkout questions the buyer answered (D357): the email says so, never the answers (4.8: the buyer's own words stay on the order). */
  answers?: number;
  /** For another language than English (D312 A10): the standard delivery word when the order's delivery is one (`null`: a carrier's own words), and the country's code. */
  deliveryKind?: "pickup" | "local" | "shipping" | "none" | null;
  countryCode?: string | null;
};

/** The new-order email (2.8): number, total, lines, delivery and country, flags and the link. Pure over the facts, which hold no personal field. */
export function newOrderEmail(store: EmailStore, orderId: string, f: NewOrderFacts, lang: AdminLang = "en"): RenderedEmail {
  const all = wordsOf(lang);
  const w = all.newOrder;
  // English keeps the order's own number format, as before; another language writes in its own (D312 A10).
  const locale = lang === "en" ? f.locale : formatOf(lang);
  const total = formatMoney(f.totalMinor, f.currency, locale);
  const balance = Math.min(Math.max(f.balanceMinor ?? 0, 0), f.totalMinor);
  const charged = formatMoney(f.totalMinor - balance, f.currency, locale);
  const due = formatMoney(balance, f.currency, locale);
  // An appointment paid at the venue, or by a deposit (D66): the order's total is not what was charged, and the email says both.
  const amounts =
    balance > 0
      ? [
          { label: w.orderTotal, value: total, strong: true },
          { label: w.chargedNow, value: charged },
          { label: w.dueAtVenue, value: due },
        ]
      : [{ label: w.totalCharged, value: total, strong: true }];
  const flags = [
    f.renewal ? w.renewal : null,
    f.business ? w.business : null,
    f.host ? fillWords(w.host, { host: f.host }) : null,
    f.gift ? w.gift : null,
    f.heldByRule ? w.held : null,
    (f.answers ?? 0) > 0 ? fillWords(w.answers, { n: f.answers ?? 0 }) : null,
  ].filter((x): x is string => x !== null);
  const delivery = lang === "en" ? f.delivery : (f.deliveryKind ? w[f.deliveryKind] : f.delivery);
  const country = lang === "en" ? f.country : (f.countryCode ? countryName(f.countryCode, lang) : f.country);
  return renderEmail({
    subject: fillWords(w.subject, { number: f.number, total }),
    preview: fillWords(w.preview, { store: store.name, number: f.number, total }),
    lang: ADMIN_LANG_FACTS[lang].tag,
    footer: emailFooter(store, footerText(lang)),
    blocks: [
      { type: "heading", text: w.heading },
      { type: "paragraph", text: balance > 0 ? fillWords(w.venueText, { number: f.number, total, charged, due }) : fillWords(w.paidText, { number: f.number, total }) },
      ...lineRows(f.lines, all),
      { type: "lines", rows: amounts },
      { type: "paragraph", text: [fillWords(w.delivery, { delivery }), country ? fillWords(w.country, { country }) : null].filter(Boolean).join("\n") },
      ...(flags.length > 0 ? [{ type: "paragraph" as const, text: flags.join("\n") }] : []),
      { type: "button", text: w.button, url: adminUrl(store.slug, `/orders/${orderId}`) },
    ],
  });
}

/** The facts of a paid order for its staff email, or null when it gets none: copied, a weekly box's delivery, cancelled, anonymised, or not found. */
async function newOrderFacts(storeId: string, orderId: string): Promise<NewOrderFacts | null> {
  const [row] = await db().execute<Row>(sql`
    select o.status::text as status, o.copied_from is not null as copied, o.anonymised_at is not null as anonymised, o.restricted_at is not null as restricted,
      o.held_by_rule is not null and o.held_at is not null as held_by_rule,
      exists (select 1 from commerce.standing_deliveries d where d.store_id = o.store_id and d.order_id = o.id) as box,
      (select h.name from commerce.hosts h where h.store_id = o.store_id and h.id = o.host_id) as host_name,
      o.subscription_id is not null and exists (
        select 1 from commerce.orders e where e.store_id = o.store_id and e.subscription_id = o.subscription_id and e.id <> o.id and e.placed_at < o.placed_at
      ) as renewal
    from commerce.orders o where o.store_id = ${storeId}::uuid and o.id = ${orderId}::uuid
  `);
  if (!row || row.copied || row.box || row.anonymised || row.restricted || row.status === "cancelled" || row.status === "pending_payment") return null;
  const order = await getOrder(storeId, orderId);
  if (!order) return null;
  return {
    number: order.number,
    totalMinor: order.totalMinor,
    balanceMinor: order.balanceMinor,
    currency: order.currency,
    locale: order.locale,
    lines: order.lines.map((l) => ({ title: l.title, quantity: l.quantity })),
    delivery: order.deliveryKept?.label ?? order.delivery?.label ?? (order.deliveryMethod === "pickup" ? "Pickup" : order.deliveryMethod === "local" ? "Local delivery" : order.ships ? "Shipping" : "No delivery"),
    deliveryKind:
      order.deliveryKept?.label ?? order.delivery?.label ? null : order.deliveryMethod === "pickup" ? "pickup" : order.deliveryMethod === "local" ? "local" : order.ships ? "shipping" : "none",
    country: countryName(order.shippingAddress?.country ?? (order.ships ? order.marketCode : null)),
    countryCode: order.shippingAddress?.country ?? (order.ships ? order.marketCode : null),
    business: order.company !== null,
    host: row.host_name ? String(row.host_name) : null,
    gift: order.gift !== null,
    heldByRule: Boolean(row.held_by_rule),
    renewal: Boolean(row.renewal),
    answers: order.checkoutAnswers.length,
  };
}

export type ReturnFacts = { number: string; orderNumber: string; kind: "withdrawal" | "return"; lines: { title: string; quantity: number }[] };

/** The return-requested email (2.8): the return and order numbers, the lines, *Withdrawal* or *Return* and the link; no reason note. */
export function returnRequestedEmail(store: EmailStore, returnId: string, f: ReturnFacts, lang: AdminLang = "en"): RenderedEmail {
  const all = wordsOf(lang);
  const w = all.returnRequested;
  const what = f.kind === "withdrawal" ? w.withdrawal : w.return;
  return renderEmail({
    subject: fillWords(w.subject, { what, number: f.number, order: f.orderNumber }),
    preview: fillWords(w.preview, { order: f.orderNumber }),
    lang: ADMIN_LANG_FACTS[lang].tag,
    footer: emailFooter(store, footerText(lang)),
    blocks: [
      { type: "heading", text: f.kind === "withdrawal" ? w.headingWithdrawal : w.headingReturn },
      { type: "paragraph", text: fillWords(w.text, { what, number: f.number, order: f.orderNumber }) },
      ...lineRows(f.lines, all),
      { type: "button", text: w.button, url: adminUrl(store.slug, `/returns/${returnId}`) },
    ],
  });
}

async function returnFacts(storeId: string, returnId: string): Promise<ReturnFacts | null> {
  const [row] = await db().execute<Row>(sql`
    select r.number, r.kind, o.number as order_number, o.copied_from is not null as copied, o.anonymised_at is not null or o.restricted_at is not null as gone
    from commerce.returns r join commerce.orders o on o.store_id = r.store_id and o.id = r.order_id
    where r.store_id = ${storeId}::uuid and r.id = ${returnId}::uuid
  `);
  if (!row || row.copied || row.gone) return null;
  const lines = await db().execute<Row>(sql`
    select ol.title, rl.quantity from commerce.return_lines rl
    join commerce.order_lines ol on ol.store_id = rl.store_id and ol.id = rl.order_line_id
    where rl.store_id = ${storeId}::uuid and rl.return_id = ${returnId}::uuid order by ol.title, ol.id
  `);
  return {
    number: String(row.number),
    orderNumber: String(row.order_number),
    kind: row.kind === "withdrawal" ? "withdrawal" : "return",
    lines: lines.map((l) => ({ title: String(l.title), quantity: Number(l.quantity) })),
  };
}

/**
 * What the briefing adds to the summary's figures (D348), already in the recipient's language: the alerts (`briefingAlerts()`), what waits on the store's
 * people (`briefingAttention()`, ecosystem plan E2.1), the checkup's findings, the targets as lines, and the note checked by `checkedNote()`. Each item
 * links to the page that acts on it.
 */
export type BriefingParts = {
  alerts: readonly Alert[];
  /** Worded and linked by the attention source, as Home says them (an admin path each). */
  attention?: readonly StoreAttentionItem[];
  checkup: readonly CheckupFinding[];
  targets: readonly { label: string; value: string }[];
  note: string | null;
};

/** The running targets as the briefing's lines, in a language: "Orders, Q4 2026" and "120 of 300", or not known yet. */
export function briefingTargetLines(cards: readonly TargetCard[], currency: string, lang: AdminLang): { label: string; value: string }[] {
  const words = analyticsWordsIn(lang).overview.target;
  const w = wordsOf(lang).summary;
  const locale = formatOf(lang);
  const day = (iso: string) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
  const period = (c: TargetCard): string => {
    const t = c.target;
    if (t.period === "week") return fillWords(words.periodWeek, { start: day(t.startsOn) });
    if (t.period === "month") return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${t.startsOn}T00:00:00Z`));
    if (t.period === "quarter") return fillWords(words.periodQuarter, { q: String(Math.floor((Number(t.startsOn.slice(5, 7)) - 1) / 3) + 1), year: t.startsOn.slice(0, 4) });
    return fillWords(words.periodCustom, { start: day(t.startsOn), end: day(t.endsOn) });
  };
  const write = (c: TargetCard, value: number): string => {
    if (c.target.metric === "orders") return new Intl.NumberFormat(locale).format(value);
    if (c.target.metric === "conversion") return `${new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value / 100)} %`;
    return formatMoney(value, currency, locale);
  };
  return cards.map((c) => ({
    label: fillWords(words.cardTitle, { metric: words.metrics[c.target.metric], period: period(c) }),
    value: c.progress.actual === null ? w.targetNotKnown : fillWords(w.targetLine, { actual: write(c, c.progress.actual), target: write(c, c.target.targetValue) }),
  }));
}

/** The staff summary email (2.8), grown into the briefing (D348) when given its parts: the period's figures with a link each; nothing per customer. */
export function summaryEmail(store: EmailStore, kind: "daily" | "weekly", f: StaffSummaryFigures, lang: AdminLang = "en", parts?: BriefingParts): RenderedEmail {
  const w = wordsOf(lang).summary;
  const money = (minor: number) => formatMoney(minor, f.currency, formatOf(lang));
  const daily = kind === "daily";
  const period = daily ? fillWords(w.periodDay, { to: f.to }) : fillWords(w.periodWeek, { from: f.from, to: f.to });
  const beside = (now: string, before: string | null) => (before === null ? now : fillWords(w.before, { now, before }));
  const rows = [
    { label: w.paidOrders, value: beside(String(f.orders), parts && f.before ? String(f.before.orders) : null) },
    { label: w.netSales, value: beside(money(f.netSalesMinor), parts && f.before ? money(f.before.netSalesMinor) : null), strong: true },
    { label: w.refunds, value: money(f.refundsMinor) },
    // What was left after costs (D415), the Finance page's contribution profit; only where enough sales have a cost price to say.
    ...(parts && f.profitMinor !== undefined && f.profitMinor !== null
      ? [{ label: w.profit, value: f.profitEstimated ? fillWords(w.profitEstimated, { amount: money(f.profitMinor) }) : money(f.profitMinor) }]
      : []),
    { label: w.returnsRequested, value: String(f.returnsRequested) },
  ];
  const actionRow = (label: string, action: BriefingAction) => ({ label, value: action.kind === "open" ? w.open : w.actions[action.kind], url: adminUrl(store.slug, action.href) });
  // An attention item's link is an admin path (`/admin/{store}/…`), as on Home.
  const storeBase = `/admin/${store.slug}`;
  const attentionRow = (item: StoreAttentionItem) => ({
    label: item.text,
    value: item.action,
    url: adminUrl(store.slug, item.href.startsWith(storeBase) ? item.href.slice(storeBase.length) : item.href),
  });
  const briefing: EmailBlock[] = parts
    ? [
        ...(parts.alerts.length > 0
          ? [
              { type: "paragraph" as const, text: w.found },
              // Each with its one-press action (D416): a page that prepares the work, never the work itself.
              { type: "lines" as const, rows: parts.alerts.map((a) => actionRow(a.text, alertAction(a))) },
            ]
          : []),
        ...(parts.attention && parts.attention.length > 0
          ? [{ type: "paragraph" as const, text: w.attention }, { type: "lines" as const, rows: parts.attention.map(attentionRow) }]
          : []),
        ...(parts.checkup.length > 0
          ? [
              { type: "paragraph" as const, text: w.checkup },
              {
                type: "lines" as const,
                rows: parts.checkup.map((c) => actionRow(countWords(c.count, w.checkupWords[c.key], { n: c.count }), checkupAction(c))),
              },
            ]
          : []),
        ...(parts.targets.length > 0
          ? [
              { type: "paragraph" as const, text: w.targets },
              { type: "lines" as const, rows: parts.targets.map((t) => ({ ...t, url: adminUrl(store.slug, "/analytics") })) },
            ]
          : []),
        ...(parts.note ? [{ type: "paragraph" as const, text: w.note }, { type: "paragraph" as const, text: parts.note }] : []),
      ]
    : [];
  const open = [
    { label: w.openReturns, value: String(f.openReturns) },
    { label: w.toSend, value: String(f.toSend) },
    { label: w.lowStock, value: String(f.lowStock) },
    ...(f.supportWaiting !== null ? [{ label: w.supportWaiting, value: String(f.supportWaiting) }] : []),
  ];
  return renderEmail({
    subject: fillWords(parts ? (daily ? w.subjectBriefingDay : w.subjectBriefingWeek) : daily ? w.subjectDay : w.subjectWeek, { store: store.name, from: f.from, to: f.to }),
    preview: f.orders === 0 ? (daily ? w.noOrdersDay : w.noOrdersWeek) : countWords(f.orders, w.ordersPreview, { net: money(f.netSalesMinor) }),
    lang: ADMIN_LANG_FACTS[lang].tag,
    footer: emailFooter(store, footerText(lang)),
    blocks: [
      { type: "heading", text: daily ? w.headingDay : w.headingWeek },
      { type: "paragraph", text: f.orders === 0 ? fillWords(daily ? w.noneDay : w.noneWeek, { period }) : fillWords(w.intro, { period }) },
      { type: "lines", rows },
      ...(f.unconverted > 0 ? [{ type: "paragraph" as const, text: countWords(f.unconverted, w.unconverted, { currencies: f.missingCurrencies.join(", ") }) }] : []),
      { type: "paragraph", text: w.now },
      { type: "lines", rows: open },
      ...briefing,
      { type: "button", text: w.analytics, url: adminUrl(store.slug, "/analytics") },
      { type: "button", text: w.orders, url: adminUrl(store.slug, "/orders") },
    ],
  });
}

// ---------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------

const DONE: readonly SendOutcome[] = ["sent", "logged", "duplicate", "suppressed"];

/** An email for each language, made once each (D312 A10). */
type EmailIn = RenderedEmail | ((lang: AdminLang) => RenderedEmail);

/** Sends one email to each target with its key, in the target's language; whether every one is kept (a failure is tried again with the same keys). */
async function sendToAll(
  storeId: string,
  storeName: string,
  kind: string,
  targets: readonly AlertTarget[],
  email: EmailIn,
  key: (r: AlertRecipient) => string,
  orderId: string | null,
  send: typeof sendEmail,
): Promise<{ ok: boolean; outcomes: SendOutcome[] }> {
  const made = new Map<AdminLang, RenderedEmail>();
  const emailFor = (lang: AdminLang): RenderedEmail => {
    if (typeof email !== "function") return email;
    if (!made.has(lang)) made.set(lang, email(lang));
    return made.get(lang)!;
  };
  const outcomes: SendOutcome[] = [];
  for (const t of targets) outcomes.push(await send({ storeId, kind, to: t.to, email: emailFor(t.lang), fromName: storeName, idempotencyKey: key(t.recipient), orderId }));
  return { ok: outcomes.every((o) => DONE.includes(o)), outcomes };
}

/** The new-order email to each recipient of `new_order` (2.8). Null when the order gets none. */
export async function sendNewOrderAlert(storeId: string, orderId: string, send: typeof sendEmail = sendEmail): Promise<{ ok: boolean; sent: number } | null> {
  const [facts, store, targets] = await Promise.all([newOrderFacts(storeId, orderId), storeById(storeId), alertRecipients(storeId, "new_order")]);
  if (!facts || !store) return null;
  if (targets.length === 0) return { ok: true, sent: 0 };
  // The order's own id, never its staff email's: the email log lists staff emails with their order, and the erasure of D162 holds them back with it.
  const result = await sendToAll(storeId, store.name, "staff.new_order", targets, (lang) => newOrderEmail(store, orderId, facts, lang), (r) => ALERT_KEYS.newOrder(orderId, r), orderId, send);
  return { ok: result.ok, sent: result.outcomes.filter((o) => o === "sent" || o === "logged").length };
}

/** The return-requested email to each recipient of `return_requested` (2.8). */
export async function sendReturnRequestedAlert(storeId: string, returnId: string, send: typeof sendEmail = sendEmail): Promise<{ ok: boolean; sent: number } | null> {
  const [facts, store, targets] = await Promise.all([returnFacts(storeId, returnId), storeById(storeId), alertRecipients(storeId, "return_requested")]);
  if (!facts || !store) return null;
  if (targets.length === 0) return { ok: true, sent: 0 };
  const [order] = await db().execute<Row>(sql`select order_id from commerce.returns where store_id = ${storeId}::uuid and id = ${returnId}::uuid`);
  const result = await sendToAll(
    storeId,
    store.name,
    "staff.return_requested",
    targets,
    (lang) => returnRequestedEmail(store, returnId, facts, lang),
    (r) => ALERT_KEYS.returnRequested(returnId, r),
    order ? String(order.order_id) : null,
    send,
  );
  return { ok: result.ok, sent: result.outcomes.filter((o) => o === "sent" || o === "logged").length };
}

/** What a request for a quote's staff email shows (D431): the draft's number and lines, never who asked. */
export type QuoteRequestFacts = { number: string; lines: { title: string; quantity: number }[]; priceNeeded: number };

/** The quote-requested email: the request's number, its lines and how many need a price, and the link to the draft. */
export function quoteRequestedEmail(store: EmailStore, draftId: string, f: QuoteRequestFacts, lang: AdminLang = "en"): RenderedEmail {
  const all = wordsOf(lang);
  const w = all.quoteRequested;
  return renderEmail({
    subject: fillWords(w.subject, { number: f.number }),
    preview: fillWords(w.preview, { store: store.name, number: f.number }),
    lang: ADMIN_LANG_FACTS[lang].tag,
    footer: emailFooter(store, footerText(lang)),
    blocks: [
      { type: "heading", text: w.heading },
      { type: "paragraph", text: fillWords(w.text, { number: f.number }) },
      ...lineRows(f.lines, all),
      ...(f.priceNeeded > 0 ? [{ type: "paragraph" as const, text: fillWords(w.priceNeeded, { n: f.priceNeeded }) }] : []),
      { type: "button", text: w.button, url: adminUrl(store.slug, `/orders/drafts/${draftId}`) },
    ],
  });
}

async function quoteRequestFacts(storeId: string, draftId: string): Promise<QuoteRequestFacts | null> {
  const [draft] = await db().execute<Row>(sql`
    select number from commerce.draft_orders where store_id = ${storeId}::uuid and id = ${draftId}::uuid and source = 'quote'
  `);
  if (!draft) return null;
  const lines = await db().execute<Row>(sql`
    select title, quantity, price_requested from commerce.draft_order_lines where store_id = ${storeId}::uuid and draft_id = ${draftId}::uuid order by position, id
  `);
  return {
    number: String(draft.number),
    lines: lines.map((l) => ({ title: String(l.title), quantity: Number(l.quantity) })),
    priceNeeded: lines.filter((l) => Boolean(l.price_requested)).length,
  };
}

/**
 * A shopper's request for a quote (D431) to the staff who get new orders (`new_order`'s recipients: a request is the start of one), once per
 * request and recipient. Null when the draft is not a request.
 */
export async function sendQuoteRequestedAlert(storeId: string, draftId: string, send: typeof sendEmail = sendEmail): Promise<{ ok: boolean; sent: number } | null> {
  const [facts, store, targets] = await Promise.all([quoteRequestFacts(storeId, draftId), storeById(storeId), alertRecipients(storeId, "new_order")]);
  if (!facts || !store) return null;
  if (targets.length === 0) return { ok: true, sent: 0 };
  const result = await sendToAll(
    storeId,
    store.name,
    "staff.quote_requested",
    targets,
    (lang) => quoteRequestedEmail(store, draftId, facts, lang),
    (r) => ALERT_KEYS.quoteRequested(draftId, r),
    null,
    send,
  );
  return { ok: result.ok, sent: result.outcomes.filter((o) => o === "sent" || o === "logged").length };
}

export type DisputeFacts = {
  orderNumber: string;
  orderId: string;
  amountMinor: number;
  currency: string;
  reason: string | null;
  status: DisputeStatus;
  /** The evidence deadline in the store's own time zone, in words; null when Stripe gave none. */
  due: string | null;
  /** The deadline itself and the store's time zone, so another language writes it in its own words (D312 A10). */
  dueAt?: Date | null;
  timeZone?: string;
  dashboardUrl: string;
};

/** A dispute's staff email (D288): opened, or its deadline near. The order's number, the amount, Stripe's reason and the deadline; never who the customer is. */
export function disputeEmail(store: EmailStore, kind: "opened" | "due", f: DisputeFacts, lang: AdminLang = "en"): RenderedEmail {
  const w = wordsOf(lang).dispute;
  const amount = formatMoney(f.amountMinor, f.currency, formatOf(lang));
  const needs = disputeNeedsResponse(f.status);
  const due = lang !== "en" && f.dueAt ? dueWords(f.dueAt, f.timeZone ?? "UTC", formatOf(lang)) : f.due;
  const status = lang === "en" ? DISPUTE_STATUS_WORDS[f.status] : ORDER_WORDS[lang].payment.statuses[f.status];
  return renderEmail({
    subject: kind === "opened" ? fillWords(w.subjectOpened, { order: f.orderNumber, amount }) : fillWords(w.subjectDue, { due: due ? ` ${due}` : "", order: f.orderNumber }),
    preview: kind === "opened" ? fillWords(w.previewOpened, { amount, order: f.orderNumber }) : fillWords(w.previewDue, { order: f.orderNumber }),
    lang: ADMIN_LANG_FACTS[lang].tag,
    footer: emailFooter(store, footerText(lang)),
    blocks: [
      { type: "heading", text: kind === "opened" ? w.headingOpened : w.headingDue },
      { type: "paragraph", text: kind === "opened" ? fillWords(w.textOpened, { amount, order: f.orderNumber }) : fillWords(w.textDue, { order: f.orderNumber }) },
      {
        type: "lines",
        rows: [
          { label: w.amount, value: amount, strong: true },
          // Stripe's reason stays in Stripe's words, written out in English (`disputeReasonWords()`).
          { label: w.reason, value: disputeReasonWords(f.reason) },
          { label: w.status, value: status },
          ...(due ? [{ label: needs ? w.evidenceDue : w.deadline, value: due }] : []),
        ],
      },
      { type: "paragraph", text: w.evidence },
      { type: "button", text: w.stripe, url: f.dashboardUrl },
      { type: "button", text: w.order, url: adminUrl(store.slug, `/orders/${f.orderId}`) },
    ],
  });
}

async function disputeFacts(storeId: string, disputeId: string): Promise<DisputeFacts | null> {
  const [row] = await db().execute<Row>(sql`
    select d.amount_minor, d.currency, d.reason, d.status, d.evidence_due_by, d.provider_reference, d.test_mode, o.id as order_id, o.number,
      o.copied_from is not null as copied, s.time_zone
    from commerce.payment_disputes d
    join commerce.orders o on o.store_id = d.store_id and o.id = d.order_id
    join commerce.stores s on s.id = d.store_id
    where d.store_id = ${storeId}::uuid and d.id = ${disputeId}::uuid
  `);
  if (!row || row.copied) return null;
  return {
    orderNumber: String(row.number),
    orderId: String(row.order_id),
    amountMinor: Number(row.amount_minor),
    currency: String(row.currency).trim(),
    reason: row.reason ? String(row.reason) : null,
    status: String(row.status) as DisputeStatus,
    due: row.evidence_due_by ? dueWords(new Date(String(row.evidence_due_by)), String(row.time_zone ?? "UTC")) : null,
    dueAt: row.evidence_due_by ? new Date(String(row.evidence_due_by)) : null,
    timeZone: String(row.time_zone ?? "UTC"),
    dashboardUrl: disputeDashboardUrl(String(row.provider_reference), Boolean(row.test_mode)),
  };
}

/** A dispute's email to each recipient of `dispute` (D288), once per recipient and kind. Null when it gets none (a copied order). */
export async function sendDisputeAlert(storeId: string, disputeId: string, kind: "opened" | "due", send: typeof sendEmail = sendEmail): Promise<{ ok: boolean; sent: number } | null> {
  const [facts, store, targets] = await Promise.all([disputeFacts(storeId, disputeId), storeById(storeId), alertRecipients(storeId, "dispute")]);
  if (!facts || !store) return null;
  if (targets.length === 0) return { ok: true, sent: 0 };
  const result = await sendToAll(
    storeId,
    store.name,
    kind === "opened" ? "staff.dispute" : "staff.dispute_due",
    targets,
    (lang) => disputeEmail(store, kind, facts, lang),
    (r) => (kind === "opened" ? ALERT_KEYS.disputeOpened(disputeId, r) : ALERT_KEYS.disputeDue(disputeId, r)),
    facts.orderId,
    send,
  );
  return { ok: result.ok, sent: result.outcomes.filter((o) => o === "sent" || o === "logged").length };
}

/** A held card's deadline is a day away (D289): to the recipients of new orders, once per order; the order's number and amount, never who the customer is. */
export async function sendCaptureDueAlert(storeId: string, orderId: string, send: typeof sendEmail = sendEmail): Promise<{ ok: boolean; sent: number } | null> {
  const [[row], store, targets] = await Promise.all([
    db().execute<Row>(sql`
      select o.number, o.total_minor, o.currency, o.capture_before, o.copied_from is not null as copied, s.time_zone
        from commerce.orders o join commerce.stores s on s.id = o.store_id
       where o.store_id = ${storeId}::uuid and o.id = ${orderId}::uuid and o.status = 'authorized'
    `),
    storeById(storeId),
    alertRecipients(storeId, "new_order"),
  ]);
  if (!row || row.copied || !store) return null;
  if (targets.length === 0) return { ok: true, sent: 0 };
  const email = (lang: AdminLang): RenderedEmail => {
    const w = wordsOf(lang).capture;
    const amount = formatMoney(Number(row.total_minor), String(row.currency).trim(), formatOf(lang));
    const due = dueWords(new Date(String(row.capture_before)), String(row.time_zone ?? "UTC"), formatOf(lang));
    const order = String(row.number);
    return renderEmail({
      subject: fillWords(w.subject, { order, due }),
      preview: fillWords(w.preview, { amount, due }),
      lang: ADMIN_LANG_FACTS[lang].tag,
      footer: emailFooter(store, footerText(lang)),
      blocks: [
        { type: "heading", text: w.heading },
        { type: "paragraph", text: fillWords(w.text, { amount, order, due }) },
        { type: "button", text: w.button, url: adminUrl(store.slug, `/orders/${orderId}`) },
      ],
    });
  };
  const result = await sendToAll(storeId, store.name, "staff.capture_due", targets, email, (r) => `staff-capture-due:${orderId}:${r.kind === "contact" ? "contact" : r.accountId}`, orderId, send);
  return { ok: result.ok, sent: result.outcomes.filter((o) => o === "sent" || o === "logged").length };
}

/**
 * An order on payment terms was not paid by its due day (D293): to the alert's recipients (owners by default), once per order and recipient; the order's
 * number, the amount owed and the day it was due, never who the customer or the company is.
 */
export async function sendTermsOverdueAlert(storeId: string, orderId: string, send: typeof sendEmail = sendEmail): Promise<{ ok: boolean; sent: number } | null> {
  const [[row], store, targets] = await Promise.all([
    db().execute<Row>(sql`
      select o.number, o.balance_minor, o.currency, t.due_on::text as due_on, o.copied_from is not null as copied
        from commerce.orders o join commerce.order_payment_terms t on t.store_id = o.store_id and t.order_id = o.id
       where o.store_id = ${storeId}::uuid and o.id = ${orderId}::uuid and t.paid_at is null
    `),
    storeById(storeId),
    alertRecipients(storeId, "payment_overdue"),
  ]);
  if (!row || row.copied || !store) return null;
  if (targets.length === 0) return { ok: true, sent: 0 };
  const email = (lang: AdminLang): RenderedEmail => {
    const w = wordsOf(lang).termsOverdue;
    const amount = formatMoney(Number(row.balance_minor), String(row.currency).trim(), formatOf(lang));
    const due = dayWords(String(row.due_on), formatOf(lang));
    const order = String(row.number);
    return renderEmail({
      subject: fillWords(w.subject, { order, amount, due }),
      preview: fillWords(w.preview, { order }),
      lang: ADMIN_LANG_FACTS[lang].tag,
      footer: emailFooter(store, footerText(lang)),
      blocks: [
        { type: "heading", text: w.heading },
        { type: "paragraph", text: fillWords(w.text, { amount, order, due }) },
        { type: "button", text: w.button, url: adminUrl(store.slug, `/orders/${orderId}`) },
      ],
    });
  };
  const result = await sendToAll(storeId, store.name, ALERT_EMAIL_KINDS.payment_overdue, targets, email, (r) => `staff-terms-overdue:${orderId}:${r.kind === "contact" ? "contact" : r.accountId}`, orderId, send);
  return { ok: result.ok, sent: result.outcomes.filter((o) => o === "sent" || o === "logged").length };
}

/**
 * A company the store sells to on payment terms was newly flagged in Brønnøysundregistrene (D891: bankrupt, being wound up, forcibly dissolved or
 * deleted), found by the daily register watch: to the recipients of `payment_overdue` (owners by default, the alert of money owed on terms),
 * once per company, flag and recipient; the company as the store named it, the flag and its day, and a link to the company's page.
 */
export async function sendCompanyFlagAlert(storeId: string, companyId: string, flag: RedFlag, send: typeof sendEmail = sendEmail): Promise<{ ok: boolean; sent: number } | null> {
  const [row, store, targets] = await Promise.all([
    typedRow(
      z.object({ name: col.text, day: col.textOrNull }),
      sql`
        select c.name, r.red_flag_on::text as day
          from commerce.customer_companies c
          left join commerce.register_companies r on r.organisation_number = ${orgNumberSql(sql`c.organisation_number`)}
         where c.store_id = ${storeId}::uuid and c.id = ${companyId}::uuid
      `,
    ),
    storeById(storeId),
    alertRecipients(storeId, "payment_overdue"),
  ]);
  if (!row || !store) return null;
  if (targets.length === 0) return { ok: true, sent: 0 };
  const email = (lang: AdminLang): RenderedEmail => {
    const w = wordsOf(lang).companyFlagged;
    const company = row.name;
    const flagWords = w.flags[flag];
    const day = row.day ? dayWords(row.day, formatOf(lang)) : "";
    return renderEmail({
      subject: fillWords(w.subject, { company, flag: flagWords }),
      preview: fillWords(w.preview, { flag: flagWords }),
      lang: ADMIN_LANG_FACTS[lang].tag,
      footer: emailFooter(store, footerText(lang)),
      blocks: [
        { type: "heading", text: fillWords(w.heading, { flag: flagWords }) },
        { type: "paragraph", text: fillWords(w.text, { company, flag: flagWords, day }) },
        { type: "button", text: w.button, url: adminUrl(store.slug, `/companies/${companyId}`) },
      ],
    });
  };
  const result = await sendToAll(
    storeId,
    store.name,
    ALERT_EMAIL_KINDS.payment_overdue,
    targets,
    email,
    (r) => `staff-company-flag:${companyId}:${flag}:${r.kind === "contact" ? "contact" : r.accountId}`,
    companyId,
    send,
  );
  return { ok: result.ok, sent: result.outcomes.filter((o) => o === "sent" || o === "logged").length };
}

/** The accounting systems a store may send its documents to (one at a time), by name and page. */
const ACCOUNTING_SYSTEMS = { tripletex: { name: "Tripletex", path: "/integrations/tripletex" }, fiken: { name: "Fiken", path: "/integrations/fiken" } } as const;

/**
 * What waits in the store's accounting, Tripletex (D453) or Fiken (D460): to the recipients of `accounting` (owners by default), at most once
 * a day per store and recipient while it lasts, with counts only and a link to the system's page, which says why each document waits. `day`
 * is the store's own; each system's job calls this after its run, so a store that is fine is never written to.
 */
export async function sendAccountingAlert(
  storeId: string,
  attention: { tokenRefused: boolean; waiting: number },
  day: string,
  send: typeof sendEmail = sendEmail,
  system: keyof typeof ACCOUNTING_SYSTEMS = "tripletex",
): Promise<{ ok: boolean; sent: number } | null> {
  if (!attention.tokenRefused && attention.waiting === 0) return null;
  const [store, targets] = await Promise.all([storeById(storeId), alertRecipients(storeId, "accounting")]);
  if (!store) return null;
  if (targets.length === 0) return { ok: true, sent: 0 };
  // Sent today already (to everyone it goes to): nothing is rendered or sent again.
  const [already] = await db().execute<Row>(sql`
    select count(*)::int as n from commerce.email_messages
     where store_id = ${storeId}::uuid and kind = ${ALERT_EMAIL_KINDS.accounting} and idempotency_key like ${`staff-accounting:${storeId}:${day}:%`}
  `);
  if (Number(already?.n ?? 0) >= targets.length) return { ok: true, sent: 0 };
  const email = (lang: AdminLang): RenderedEmail => {
    const w = wordsOf(lang).accounting;
    const named = ACCOUNTING_SYSTEMS[system];
    const heading = fillWords(attention.tokenRefused ? w.tokenHeading : countWords(attention.waiting, w.waitingHeading), { system: named.name });
    const text = fillWords(attention.tokenRefused ? w.tokenText : w.waitingText, { system: named.name });
    return renderEmail({
      subject: fillWords(w.subject, { store: store.name, system: named.name }),
      preview: heading,
      lang: ADMIN_LANG_FACTS[lang].tag,
      footer: emailFooter(store, footerText(lang)),
      blocks: [
        { type: "heading", text: heading },
        { type: "paragraph", text },
        { type: "button", text: fillWords(w.button, { system: named.name }), url: adminUrl(store.slug, named.path) },
      ],
    });
  };
  const result = await sendToAll(storeId, store.name, ALERT_EMAIL_KINDS.accounting, targets, email, (r) => ALERT_KEYS.accounting(storeId, day, r), null, send);
  return { ok: result.ok, sent: result.outcomes.filter((o) => o === "sent" || o === "logged").length };
}

// ---------------------------------------------------------------------------
// The queue
// ---------------------------------------------------------------------------

type Claimed = { id: string; storeId: string; event: "order.paid" | "return.requested"; subjectId: string; attempts: number; alertsDone: boolean; rulesDone: boolean };

/** When to try again after this many tries (2.11): 1, 5, 15 and 60 minutes, then every 6 hours. */
export const retryMinutes = (attempts: number): number => BACKOFF_MINUTES[attempts - 1] ?? LATER_MINUTES;

const CLAIMED_ROW = z.object({
  id: col.uuid,
  store_id: col.uuid,
  event: z.enum(["order.paid", "return.requested"]),
  subject_id: col.uuid,
  attempts: col.int,
  alerts_done: col.bool,
  rules_done: col.bool,
});

/** The due events, the oldest where there are more than `limit`. They come back in no promised order: `returning` has none. */
async function claimEvents(now: Date, limit: number, storeIds: readonly string[] | null): Promise<Claimed[]> {
  const rows = await typedRows(CLAIMED_ROW, sql`
    with due as materialized (
      select id from commerce.store_events
      where (alerts_done_at is null or rules_done_at is null) and failed_at is null and attempts < ${MAX_ATTEMPTS}
        and next_attempt_at <= ${now.toISOString()}::timestamptz and (lease_until is null or lease_until < ${now.toISOString()}::timestamptz)
        ${storeIds ? sql`and store_id = any(${uuidList(storeIds)})` : sql``}
      order by next_attempt_at, id
      limit ${limit}
      for update skip locked
    )
    update commerce.store_events e set lease_until = ${now.toISOString()}::timestamptz + make_interval(mins => ${LEASE_MINUTES}), attempts = e.attempts + 1
    from due where e.id = due.id
    returning e.id, e.store_id, e.event, e.subject_id, e.attempts, e.alerts_done_at is not null as alerts_done, e.rules_done_at is not null as rules_done
  `);
  return rows.map((r) => ({
    id: r.id,
    storeId: r.store_id,
    event: r.event,
    subjectId: r.subject_id,
    attempts: r.attempts,
    alertsDone: r.alerts_done,
    rulesDone: r.rules_done,
  }));
}

async function markPart(e: Claimed, part: "alerts" | "rules") {
  await db().execute(sql`
    update commerce.store_events set ${part === "alerts" ? sql`alerts_done_at = now()` : sql`rules_done_at = now()`}
    where store_id = ${e.storeId}::uuid and id = ${e.id}::uuid
  `);
}

async function releaseEvent(e: Claimed, now: Date, error: string | null) {
  if (error === null) {
    await db().execute(sql`update commerce.store_events set lease_until = null, last_error = null where store_id = ${e.storeId}::uuid and id = ${e.id}::uuid`);
    return;
  }
  const failed = e.attempts >= MAX_ATTEMPTS;
  await db().execute(sql`
    update commerce.store_events set lease_until = null, last_error = ${error.slice(0, 500)},
      next_attempt_at = ${new Date(now.getTime() + retryMinutes(e.attempts) * 60_000).toISOString()}::timestamptz,
      failed_at = ${failed ? sql`now()` : sql`null`}
    where store_id = ${e.storeId}::uuid and id = ${e.id}::uuid
  `);
}

/** Whether a store takes staff alerts and rules now: open, and selling (`shop` on). */
async function storeServes(storeId: string): Promise<boolean> {
  const [row] = await db().execute<Row>(sql`select commerce.store_is_active(${storeId}::uuid) and commerce.feature_on(${storeId}::uuid, 'shop') as on`);
  return Boolean(row?.on);
}

export type QueueRun = { claimed: number; done: number; retried: number; failed: number; emails: number };

/**
 * Works through the due store events (every minute, from `/api/cron/integrations`): per event first the rules, then the alerts, each part marked done so a
 * retry does only what is left. A store that is not open or has the shop off has both parts marked done with nothing sent (4.7). Never throws.
 */
export async function processStoreEvents(
  options: {
    now?: Date;
    limit?: number;
    /** Only these stores' events (a store's own retry, and tests); every store's when absent. */
    storeIds?: readonly string[];
    send?: typeof sendEmail;
    runRules?: (e: { id: string; storeId: string; subjectId: string }) => Promise<void>;
  } = {},
): Promise<QueueRun> {
  const now = options.now ?? new Date();
  const out: QueueRun = { claimed: 0, done: 0, retried: 0, failed: 0, emails: 0 };
  let claimed: Claimed[];
  try {
    claimed = await claimEvents(now, options.limit ?? 100, options.storeIds ?? null);
  } catch (error) {
    log("error", "staff_alerts.events_claim_failed", {}, error);
    return out;
  }
  out.claimed = claimed.length;
  const runRules = options.runRules ?? (async (e: { id: string; storeId: string; subjectId: string }) => (await import("./order-rules")).runRulesFor(e));
  for (const e of claimed) {
    try {
      if (!(await storeServes(e.storeId))) {
        if (!e.rulesDone) await markPart(e, "rules");
        if (!e.alertsDone) await markPart(e, "alerts");
        await releaseEvent(e, now, null);
        out.done++;
        continue;
      }
      if (!e.rulesDone) {
        if (e.event === "order.paid") await runRules({ id: e.id, storeId: e.storeId, subjectId: e.subjectId });
        await markPart(e, "rules");
      }
      if (!e.alertsDone) {
        const result =
          e.event === "order.paid"
            ? await sendNewOrderAlert(e.storeId, e.subjectId, options.send)
            : await sendReturnRequestedAlert(e.storeId, e.subjectId, options.send);
        if (result && !result.ok) throw new Error("an email could not be sent");
        out.emails += result?.sent ?? 0;
        await markPart(e, "alerts");
        // A paid order also rings the staff devices that asked for it (D361), once, after its emails: best effort, never retried.
        if (e.event === "order.paid" && result) await (await import("./push")).sendOrderPush(e.storeId, e.subjectId);
      }
      await releaseEvent(e, now, null);
      out.done++;
    } catch (error) {
      const message = error instanceof Error ? error.message : "failed";
      await releaseEvent(e, now, message).catch(() => {});
      if (e.attempts >= MAX_ATTEMPTS) out.failed++;
      else out.retried++;
    }
  }
  return out;
}

/** How many of a store's events could not be handled after every try (the Home page's *Staff alerts could not be sent*). */
export async function failedStoreEvents(storeId: string): Promise<number> {
  const [row] = await db().execute<Row>(sql`
    select count(*)::int as n from commerce.store_events where store_id = ${storeId}::uuid and failed_at is not null and failed_at > now() - interval '30 days'
  `);
  return Number(row?.n ?? 0);
}

/** Deletes store events 30 days after both parts were done or they failed (3.5; application code, no `DELETE` in SQL functions). Returns how many. */
export async function pruneStoreEvents(now = new Date()): Promise<number> {
  const rows = await db().execute<Row>(sql`
    delete from commerce.store_events
    where (alerts_done_at is not null and rules_done_at is not null and greatest(alerts_done_at, rules_done_at) < ${now.toISOString()}::timestamptz - interval '30 days')
       or (failed_at is not null and failed_at < ${now.toISOString()}::timestamptz - interval '30 days')
    returning id
  `);
  return rows.length;
}

// ---------------------------------------------------------------------------
// The summary
// ---------------------------------------------------------------------------

/**
 * The daily or weekly summary (five-minute job, 4.7): for each open, selling store with a summary chosen, once its local hour (and weekday) has come and the
 * period was not sent yet: the figures built once, one email per recipient of `summary` (key per store, period and recipient), then the period marked
 * sent. Never throws.
 */
export async function sendDueSummaries(
  options: { now?: Date; send?: typeof sendEmail; note?: (store: Store, lang: AdminLang, items: readonly string[]) => Promise<string | null> } = {},
): Promise<{ stores: number; emails: number }> {
  const report = jobReport();
  const now = options.now ?? new Date();
  const send = options.send ?? sendEmail;
  const out = { stores: 0, emails: 0 };
  let rows: Row[];
  try {
    rows = await db().execute<Row>(sql`
      select a.store_id, s.slug, s.time_zone, a.summary, a.summary_weekday, a.summary_hour, a.summary_last_period
      from commerce.staff_alert_settings a join commerce.stores s on s.id = a.store_id
      where a.summary <> 'off' and commerce.store_is_active(s.id) and commerce.feature_on(s.id, 'shop')
    `);
  } catch (error) {
    report(error, "stores");
    return out;
  }
  for (const row of rows) {
    const storeId = String(row.store_id);
    try {
      const due = summaryDue({
        summary: row.summary as SummaryKind,
        weekday: Number(row.summary_weekday),
        hour: Number(row.summary_hour),
        lastPeriod: row.summary_last_period ? String(row.summary_last_period) : null,
        now: localNow(now, storeZoneOf(row.time_zone)),
      });
      if (!due) continue;
      const [store, emailStore, targets] = await Promise.all([getStore(String(row.slug)), storeById(storeId), alertRecipients(storeId, "summary")]);
      if (!store || !emailStore) continue;
      let ok = true;
      if (targets.length > 0) {
        const figures = await staffSummaryFigures(store, due);
        // The briefing (D348): the alerts, the checkup and the targets, read once; a quiet period (no paid order, no alert) sends nothing.
        const facts = await briefingFacts(store, now);
        if (!quietPeriod(figures.orders, facts)) {
          const parts = new Map<AdminLang, BriefingParts>();
          for (const lang of new Set(targets.map((t) => t.lang))) {
            const alerts = briefingAlerts(facts, lang);
            const attention = briefingAttention(facts, lang);
            const lines = briefingTargetLines(facts.targets, figures.currency, lang);
            const w = wordsOf(lang).summary;
            const items = [
              ...alerts.map((a) => a.text),
              ...attention.map((a) => a.text),
              ...facts.checkup.map((c) => countWords(c.count, w.checkupWords[c.key], { n: c.count })),
              ...lines.map((l) => `${l.label}: ${l.value}`),
            ];
            const note = await (options.note ?? briefingNote)(store, lang, items);
            parts.set(lang, { alerts, attention, checkup: facts.checkup, targets: lines, note });
          }
          const result = await sendToAll(storeId, emailStore.name, "staff.summary", targets, (lang) => summaryEmail(emailStore, row.summary as "daily" | "weekly", figures, lang, parts.get(lang)), (r) => ALERT_KEYS.summary(storeId, due.key, r), null, send);
          ok = result.ok;
          out.emails += result.outcomes.filter((o) => o === "sent" || o === "logged").length;
        }
      }
      if (!ok) continue;
      await db().execute(sql`update commerce.staff_alert_settings set summary_last_period = ${due.key} where store_id = ${storeId}::uuid`);
      out.stores++;
    } catch (error) {
      report(error, "summary");
      log("error", "staff_alerts.summary_failed", { storeId }, error);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Analytics alerts by email (D348)
// ---------------------------------------------------------------------------

/** The store hour from which the day's analytics alerts are emailed: every rule's own hour has passed by then (the latest, the weekday's revenue, is 20:00). */
export const ALERT_EMAIL_HOUR = 20;
const ALERT_SENDS_KEPT_DAYS = 90;
const FLOOR_RANK: Record<AlertFloor, number> = { urgent: 0, warning: 1, info: 2 };
const SEVERITY_RANK: Record<Alert["severity"], number> = { urgent: 0, warning: 1, info: 2, good: 3 };

export const ALERT_FLOORS = ["urgent", "warning", "info"] as const;
export type AlertFloor = (typeof ALERT_FLOORS)[number];

/** Whether an alert is at or above the store's floor; good news is never emailed. */
export const aboveFloor = (alert: Pick<Alert, "severity">, floor: AlertFloor): boolean => alert.severity !== "good" && SEVERITY_RANK[alert.severity] <= FLOOR_RANK[floor];

/** The analytics alerts email (D348): each alert's words and figures and its page; nothing per customer. */
export function analyticsAlertsEmail(store: EmailStore, day: string, alerts: readonly Alert[], lang: AdminLang = "en"): RenderedEmail {
  const w = wordsOf(lang).analyticsAlerts;
  const severity = analyticsWordsIn(lang).alerts.severity;
  return renderEmail({
    subject: fillWords(w.subject, { store: store.name }),
    preview: countWords(alerts.length, w.preview, { n: alerts.length }),
    lang: ADMIN_LANG_FACTS[lang].tag,
    footer: emailFooter(store, footerText(lang)),
    blocks: [
      { type: "heading", text: w.heading },
      { type: "paragraph", text: fillWords(w.intro, { day }) },
      ...alerts.flatMap((a): EmailBlock[] => [
        { type: "divider" },
        { type: "paragraph", text: `${severity[a.severity]}: ${a.text}` },
        ...(a.evidence.length > 0
          ? [{ type: "lines" as const, rows: a.evidence.map((e) => ({ label: e.label, value: e.baseline ? `${e.value} (${fillWords(w.against, { baseline: e.baseline })})` : e.value, muted: true })) }]
          : []),
        { type: "button", text: a.action || w.open, url: adminUrl(store.slug, a.href.startsWith("/") ? a.href : `/${a.href}`) },
      ]),
      { type: "divider" },
      { type: "paragraph", text: w.settings },
      { type: "button", text: w.overview, url: adminUrl(store.slug, "/analytics") },
    ],
  });
}

/**
 * The analytics alerts by email (every-minute integrations job, D348): for each open, selling store with someone chosen for them, once per store day
 * from `ALERT_EMAIL_HOUR` in the store's time (the day claimed first in `staff_alert_settings.alerts_checked_on`), the alerts worked out once
 * (`alertSnapshotFor()`, so the page's own minimum volumes, and `PAID` without copied or host orders), those at or above the store's floor and not
 * emailed today (rows of `analytics_alert_sends` claimed first), worded in each recipient's language, one email per recipient. Never throws.
 */
export async function sendAnalyticsAlertEmails(options: { now?: Date; send?: typeof sendEmail } = {}): Promise<{ stores: number; emails: number }> {
  const report = jobReport();
  const now = options.now ?? new Date();
  const send = options.send ?? sendEmail;
  const out = { stores: 0, emails: 0 };
  let rows: Row[];
  try {
    rows = await db().execute<Row>(sql`
      select s.id as store_id, s.slug, s.time_zone, coalesce(a.alert_floor, 'warning') as alert_floor, a.alerts_checked_on::text as checked_on
      from commerce.stores s left join commerce.staff_alert_settings a on a.store_id = s.id
      where commerce.store_is_active(s.id) and commerce.feature_on(s.id, 'shop')
        and (exists (select 1 from commerce.staff_alert_recipients r where r.store_id = s.id and 'analytics' = any(r.events))
          or 'analytics' = any(coalesce(a.contact_events, '{}'::text[])))
    `);
  } catch (error) {
    report(error, "stores");
    return out;
  }
  for (const row of rows) {
    const storeId = String(row.store_id);
    try {
      const local = localNow(now, storeZoneOf(row.time_zone));
      if (local.hour < ALERT_EMAIL_HOUR || row.checked_on === local.date) continue;
      // The day is claimed before anything is worked out, so overlapping runs check a store once a day.
      const claimed = await db().execute<Row>(sql`
        insert into commerce.staff_alert_settings (store_id, alerts_checked_on) values (${storeId}::uuid, ${local.date}::date)
        on conflict (store_id) do update set alerts_checked_on = excluded.alerts_checked_on
          where commerce.staff_alert_settings.alerts_checked_on is distinct from excluded.alerts_checked_on
        returning store_id
      `);
      if (claimed.length === 0) continue;
      await db().execute(sql`delete from commerce.analytics_alert_sends where store_id = ${storeId}::uuid and day < ${local.date}::date - ${ALERT_SENDS_KEPT_DAYS}::int`);
      const [store, emailStore, targets] = await Promise.all([getStore(String(row.slug)), storeById(storeId), alertRecipients(storeId, "analytics")]);
      if (!store || !emailStore || targets.length === 0) continue;
      const snapshot = await alertSnapshotFor(store, now);
      const floor = (ALERT_FLOORS as readonly string[]).includes(String(row.alert_floor)) ? (String(row.alert_floor) as AlertFloor) : "warning";
      const due = alertsFor(snapshot).filter((a) => aboveFloor(a, floor));
      if (due.length === 0) continue;
      const fresh = new Set<string>();
      for (const alert of due) {
        const [kept] = await db().execute<Row>(sql`
          insert into commerce.analytics_alert_sends (store_id, day, alert_id, severity) values (${storeId}::uuid, ${local.date}::date, ${alert.id.slice(0, 80)}, ${alert.severity})
          on conflict do nothing returning alert_id
        `);
        if (kept) fresh.add(alert.id);
      }
      if (fresh.size === 0) continue;
      const email = (lang: AdminLang) => analyticsAlertsEmail(emailStore, local.date, alertsFor(snapshot, analyticsWordsIn(lang).alertText).filter((a) => fresh.has(a.id)), lang);
      const result = await sendToAll(storeId, emailStore.name, "staff.analytics_alerts", targets, email, (r) => `staff-analytics:${storeId}:${local.date}:${recipientKey(r)}`, null, send);
      out.emails += result.outcomes.filter((o) => o === "sent" || o === "logged").length;
      out.stores++;
    } catch (error) {
      report(error, "email");
      log("error", "analytics_alerts.email_failed", { store: storeId }, error);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// The briefing's offer on Home (D348)
// ---------------------------------------------------------------------------

/** Whether Home offers the briefing to an owner: it is off and no owner said *Not now*. */
export async function briefingOffered(storeId: string): Promise<boolean> {
  const [row] = await db().execute<Row>(sql`select summary, briefing_offer_dismissed_at from commerce.staff_alert_settings where store_id = ${storeId}::uuid`);
  return !row || (String(row.summary) === "off" && row.briefing_offer_dismissed_at === null);
}

/**
 * Turns the briefing on from Home's one press (D348), for an owner: the frequency chosen, the owner among its recipients, every other choice kept (the
 * defaults written out first when the page was never saved, as `recipientsFor()` reads them). Audited `notification.briefing_on`.
 */
export async function turnOnBriefing(storeId: string, accountId: string, kind: "daily" | "weekly"): Promise<SaveStaffAlertsResult> {
  const [owner] = await db().execute<Row>(sql`
    select 1 from commerce.store_members where store_id = ${storeId}::uuid and account_id = ${accountId}::uuid and role = 'owner' and disabled_at is null
      and (expires_at is null or expires_at > now())
  `);
  if (!owner) return { ok: false, problem: "not_owner", message: "Only an owner turns on the briefing." };
  const [members, settings] = await Promise.all([alertMembers(storeId), readSettings(storeId)]);
  const current = new Map<string, StaffAlertEvent[]>();
  if (settings.choices.configuredAt === null) {
    for (const [id, events] of defaultRecipients(members, settings.choices.hasContact).accounts) current.set(id, [...events]);
  } else {
    for (const r of settings.choices.recipients) current.set(r.accountId, r.events.filter(isStaffAlertEvent));
  }
  current.set(accountId, [...new Set([...(current.get(accountId) ?? []), "summary" as const])]);
  const contact = settings.choices.configuredAt === null ? defaultRecipients(members, settings.choices.hasContact).contact : settings.choices.contactEvents.filter(isStaffAlertEvent);
  await db().transaction(async (tx) => {
    await tx.execute(sql`
      insert into commerce.staff_alert_settings (store_id, configured_at, summary, summary_weekday, summary_hour, contact_events, updated_by)
      values (${storeId}::uuid, now(), ${kind}, ${settings.summaryWeekday}, ${settings.summaryHour}, ${`{${contact.join(",")}}`}::text[], ${accountId}::uuid)
      on conflict (store_id) do update set configured_at = now(), summary = excluded.summary, contact_events = excluded.contact_events,
        updated_by = excluded.updated_by, updated_at = now()
    `);
    await tx.execute(sql`delete from commerce.staff_alert_recipients where store_id = ${storeId}::uuid`);
    for (const [id, events] of current) {
      if (events.length === 0 || !members.some((m) => m.accountId === id)) continue;
      await tx.execute(sql`
        insert into commerce.staff_alert_recipients (store_id, account_id, events) values (${storeId}::uuid, ${id}::uuid, ${`{${events.join(",")}}`}::text[])
      `);
    }
  });
  await audit(accountId, storeId, "notification.briefing_on", { summary: kind });
  return { ok: true };
}

/** *Not now* on Home's offer (D348), for an owner: the offer is not shown again; the Staff alerts page still turns the briefing on. */
export async function dismissBriefingOffer(storeId: string, accountId: string): Promise<boolean> {
  const rows = await db().execute<Row>(sql`
    insert into commerce.staff_alert_settings (store_id, briefing_offer_dismissed_at, updated_by)
    select ${storeId}::uuid, now(), ${accountId}::uuid
    where exists (select 1 from commerce.store_members where store_id = ${storeId}::uuid and account_id = ${accountId}::uuid and role = 'owner' and disabled_at is null)
    on conflict (store_id) do update set briefing_offer_dismissed_at = now(), updated_at = now()
    returning store_id
  `);
  return rows.length > 0;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

export type StaffTestResult = { ok: true; outcome: SendOutcome } | { ok: false; problem: "not_owner" | "limit" | "no_address"; message: string };

/**
 * *Send a test* per event (2.4 point 3): the event's email with made-up facts (no real order), to the owner's own address, kind `staff.test`, the subject
 * prefixed *[Test]*; ten a person an hour, shared with the notification tests.
 */
export async function sendStaffTest(storeId: string, event: StaffAlertEvent, account: { id: string; email: string | null }, now = new Date()): Promise<StaffTestResult> {
  const [owner] = await db().execute<Row>(sql`
    select a.admin_locale from commerce.store_members m join commerce.accounts a on a.id = m.account_id
    where m.store_id = ${storeId}::uuid and m.account_id = ${account.id}::uuid and m.role = 'owner' and m.disabled_at is null
  `);
  if (!owner) return { ok: false, problem: "not_owner", message: "Only an owner sends staff alert tests." };
  if (!account.email) return { ok: false, problem: "no_address", message: "Your account has no email address to send the test to." };
  const slot = await takeTestSlot(storeId, account.id, now);
  if (!slot.ok) return { ok: false, problem: "limit", message: `You have sent ${TESTS_PER_HOUR} test emails this hour. Try again after the hour.` };
  const store = await storeById(storeId);
  if (!store) return { ok: false, problem: "not_owner", message: "The store was not found." };
  const currency = store.markets[0]?.nativeCurrency ?? "EUR";
  const sampleLines = [
    { title: "Sample product", quantity: 2 },
    { title: "Another sample product", quantity: 1 },
  ];
  const sampleId = "00000000-0000-4000-8000-000000000000";
  // In the owner's own admin language, as the real email to them would be (D312 A10).
  const lang = adminLangOf(owner.admin_locale ? String(owner.admin_locale) : null);
  const email: RenderedEmail =
    event === "dispute"
      ? disputeEmail(store, "opened", {
          orderNumber: "1001",
          orderId: sampleId,
          amountMinor: 59700,
          currency,
          reason: "product_not_received",
          status: "needs_response",
          due: dueWords(new Date(now.getTime() + 7 * 86_400_000), "UTC"),
          dueAt: new Date(now.getTime() + 7 * 86_400_000),
          timeZone: "UTC",
          dashboardUrl: disputeDashboardUrl("dp_test", true),
        }, lang)
      : event === "return_requested"
      ? returnRequestedEmail(store, sampleId, { number: "R-1001-1", orderNumber: "1001", kind: "return", lines: sampleLines }, lang)
      : event === "analytics"
      ? analyticsAlertsEmail(store, "2026-01-01", [
          { id: "sample", severity: "warning", text: "Sample: refunds of a product are higher than usual.", href: "/analytics/products", action: "", evidence: [], size: 1 },
        ], lang)
      : event === "summary"
        ? summaryEmail(store, "daily", {
            from: "2026-01-01",
            to: "2026-01-01",
            orders: 3,
            netSalesMinor: 59700,
            refundsMinor: 0,
            currency,
            unconverted: 0,
            missingCurrencies: [],
            returnsRequested: 0,
            openReturns: 1,
            toSend: 2,
            lowStock: 0,
            supportWaiting: null,
          }, lang)
        : newOrderEmail(store, sampleId, {
            number: "1001",
            totalMinor: 59700,
            currency,
            locale: "en-GB",
            lines: sampleLines,
            delivery: "Shipping",
            country: countryName(store.details.country),
            business: false,
            host: null,
            gift: false,
            heldByRule: false,
            renewal: false,
            deliveryKind: "shipping",
            countryCode: store.details.country,
          }, lang);
  const outcome = await sendEmail({
    storeId,
    kind: "staff.test",
    to: account.email,
    email: { ...email, subject: fillWords(wordsOf(lang).testPrefix, { subject: email.subject }) },
    fromName: store.name,
    idempotencyKey: `staff-test:${crypto.randomUUID()}`,
  });
  return { ok: true, outcome };
}

/** The kinds of staff email each event sends (for the page and the canary test). */
export const ALERT_EMAIL_KINDS: Record<StaffAlertEvent, string> = {
  new_order: "staff.new_order",
  return_requested: "staff.return_requested",
  refund_overdue: "return.overdue",
  low_stock: "stock.low",
  summary: "staff.summary",
  automation: "automation.notify",
  dispute: "staff.dispute",
  payment_overdue: "staff.payment_overdue",
  analytics: "staff.analytics_alerts",
  accounting: "staff.accounting",
};

/** An account erased (D377) is told of nothing again: its choices in every store go, inside the erasure's transaction. */
export async function forgetAlertRecipientIn(tx: Pick<ReturnType<typeof db>, "execute">, accountId: string): Promise<void> {
  await tx.execute(sql`delete from commerce.staff_alert_recipients where account_id = ${accountId}::uuid`);
}
