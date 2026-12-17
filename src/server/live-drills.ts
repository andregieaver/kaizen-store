import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db, longerTimeout } from "@/db/client";
import { DRILL_PROMPT } from "@/lib/dream-factory";
import { sameEmail } from "@/lib/email-address";
import { DRILL_EMAIL_DOMAIN, DRILL_WORDS, dreamDrillOutcome, drillPlan, PILOT_TASKS, pilotProblems, publishOutcome, type DrillKind, type DrillResult, type PilotProduct, type PilotTurn } from "@/lib/live-drills";
import { siteUrl } from "@/lib/site";

import { runAgentEval } from "./agent-eval";
import { ownConnection } from "./ai";
import { activeAccount, audit, passMembership } from "./auth";
import { log } from "./log";
import { markSent, refundOrder, getOrderAdmin } from "./order-admin";
import { decideApproval, runTurn, type Principal } from "./owner-assistant";
import { pagesTag, storeTag } from "@/lib/cache-tags";
import { memberCan } from "./permissions";
import { readMissingPaymentFacts } from "./payment-facts";
import { writePlatformLegalPages } from "./platform-legal";
import { testPayment } from "./payment-mode-sql";
import { removeStoreFolder } from "./media";
import { setArchived } from "./products";
import { refreshTag } from "./refresh";
import { confirmSelfSignup, selfServeOn, startSelfSignup } from "./self-signup";
import { storeSlugOf } from "./stores";
import { connectWebhookUrl, platformStripe, type WebhookKind } from "./stripe";
import { adminAuth } from "./supabase-admin";
import { col, typedRows } from "./typed-rows";
import type { PaymentModeName } from "@/lib/stripe-account";
import { jobReport } from "./cache-events";

/**
 * Live drills (consolidation, D406): Kaizena Flow runs a store's money paths for real in Stripe's test mode and keeps what each found, so a person or an AI
 * can see that refunds, marking sent, payment facts and the webhooks work in production, not only in tests. Requested by a platform admin (`requestDrills()`)
 * and run only by `runLiveDrills()` in the five-minute dispatcher, a request at a time. A store whose checkout is not in test mode is refused before
 * anything runs, and a drill touches only an order whose every payment was made on a test account and whose email is at Resend's test domain
 * (`DRILL_EMAIL_DOMAIN`): never real money, never a shopper. Each drill goes through the screens' own functions (`markSent()`, `refundOrder()`).
 */

const NOTE = "Live drill (D406)";

/** A platform admin's request for a store's drills. Returns the request's id, or why not. */
export async function requestDrills(storeId: string, kinds: readonly string[], accountId: string | null): Promise<{ ok: true; id: string } | { ok: false; problem: string }> {
  const plan = drillPlan(kinds);
  if (plan.length === 0) return { ok: false, problem: "Choose at least one drill." };
  if (!(await inTestMode(storeId))) return { ok: false, problem: "Drills run only on a store whose checkout is in Stripe's test mode." };
  const [row] = await db().execute<{ id: string }>(sql`
    insert into commerce.live_drills (store_id, requested_by, kinds) values (${storeId}::uuid, ${accountId}::uuid, ${`{${plan.join(",")}}`}::text[]) returning id
  `);
  return { ok: true, id: String(row.id) };
}

async function inTestMode(storeId: string): Promise<boolean> {
  const rows = await db().execute(sql`
    select 1 from commerce.payment_providers where store_id = ${storeId}::uuid and provider = 'stripe' and enabled and active_mode = 'test'
  `);
  return rows.length > 0;
}

/** Orders a drill may touch: the store's, paid to Resend's test domain, every payment on a test account, and at least one payment captured. */
const DRILL_ORDER = (o: string) => sql.raw(`${o}`);
function drillOrders(storeId: string) {
  const o = DRILL_ORDER("o");
  return sql`
    ${o}.store_id = ${storeId}::uuid and ${o}.copied_from is null and lower(${o}.email) like ${`%${DRILL_EMAIL_DOMAIN}`}
    and exists (select 1 from commerce.payments p where p.store_id = ${o}.store_id and p.order_id = ${o}.id and p.provider = 'stripe' and p.status = 'captured')
    and not exists (select 1 from commerce.payments p where p.store_id = ${o}.store_id and p.order_id = ${o}.id and not ${testPayment("p")})
  `;
}

const ORDER_ROW = z.object({ id: col.uuid, number: col.text });

async function pickOrder(storeId: string, extra: ReturnType<typeof sql>): Promise<{ id: string; number: string } | null> {
  const rows = await typedRows(ORDER_ROW, sql`select o.id, o.number from commerce.orders o where ${drillOrders(storeId)} and ${extra} order by o.placed_at limit 1`);
  return rows[0] ?? null;
}

/**
 * The database's own door (docs/security.md 2.1, PSI SEC-03), read from the production database itself: the roles Supabase's Data API signs in as
 * have no use of `commerce`, no grant on a table in it and no default grant that a new table would inherit. Not the store's: the platform's.
 */
async function doorDrill(): Promise<DrillResult> {
  const rows = await typedRows(
    z.object({ role: col.text, usage: col.bool, tables: col.int, defaults: col.int }),
    sql`
      select r.rolname as role, has_schema_privilege(r.rolname, 'commerce', 'USAGE') as usage,
        (select count(*)::int from information_schema.role_table_grants g where g.table_schema = 'commerce' and g.grantee = r.rolname) as tables,
        (select count(*)::int from pg_default_acl d join pg_namespace n on n.oid = d.defaclnamespace, aclexplode(d.defaclacl) a
          where n.nspname = 'commerce' and a.grantee = r.oid) as defaults
      from pg_roles r where r.rolname in ('anon', 'authenticated')
    `,
  );
  if (rows.length === 0) return { kind: "database_door", outcome: "skipped", detail: "This database has no Data API roles." };
  const open = rows.filter((r) => r.usage || r.tables > 0 || r.defaults > 0);
  return open.length === 0
    ? { kind: "database_door", outcome: "passed", detail: `${rows.map((r) => r.role).join(" and ")}: no use of commerce, no table grant, no default grant.` }
    : {
        kind: "database_door",
        outcome: "failed",
        detail: open.map((r) => `${r.role}: ${[r.usage && "uses the schema", r.tables > 0 && `${r.tables} table grants`, r.defaults > 0 && `${r.defaults} default grants`].filter(Boolean).join(", ")}`).join("; "),
      };
}

async function webhooksDrill(): Promise<DrillResult> {
  const origin = siteUrl();
  const rows = await typedRows(
    z.object({ mode: col.text, kind: col.text, url: col.text }),
    sql`select mode, kind, url from commerce.platform_webhooks where provider = 'stripe'`,
  );
  const off = rows.filter((r) => r.url !== connectWebhookUrl(origin, r.mode as PaymentModeName, r.kind as WebhookKind));
  const [events] = await typedRows(
    z.object({ received: col.int, failed: col.int }),
    sql`select count(*)::int as received, count(*) filter (where last_error is not null)::int as failed
        from commerce.webhook_events where provider = 'stripe' and received_at > now() - interval '1 day'`,
  );
  if (rows.length === 0) return { kind: "webhooks", outcome: "failed", detail: "No Stripe endpoint is connected." };
  if (off.length > 0) return { kind: "webhooks", outcome: "failed", detail: `${off.length} of ${rows.length} endpoints are not at ${origin}.` };
  if (events.failed > 0) return { kind: "webhooks", outcome: "failed", detail: `${events.failed} of ${events.received} events in the last day failed.` };
  return { kind: "webhooks", outcome: "passed", detail: `${rows.length} endpoints at ${origin}; ${events.received} events in the last day, none failed.` };
}

async function factsDrill(storeId: string): Promise<DrillResult> {
  await readMissingPaymentFacts(20, { storeIds: [storeId] });
  const [row] = await typedRows(
    z.object({ paid: col.int, unread: col.int }),
    sql`select count(*)::int as paid, count(*) filter (where p.facts_read_at is null)::int as unread
        from commerce.payments p join commerce.orders o on o.id = p.order_id and o.store_id = p.store_id
        where ${drillOrders(storeId)} and p.provider = 'stripe' and p.status = 'captured' and p.created_at > now() - interval '1 day'`,
  );
  if (row.paid === 0) return { kind: "payment_facts", outcome: "skipped", detail: "No drill order was paid in the last day." };
  return row.unread === 0
    ? { kind: "payment_facts", outcome: "passed", detail: `${row.paid} payments, each read.` }
    : { kind: "payment_facts", outcome: "failed", detail: `${row.unread} of ${row.paid} payments were not read from Stripe.` };
}

async function invoicesDrill(storeId: string): Promise<DrillResult> {
  const { issueWaitingInvoices, ordersWithInvoice } = await import("./invoice-issue");
  await issueWaitingInvoices(storeId);
  const row = await ordersWithInvoice(sql`${drillOrders(storeId)} and o.placed_at > now() - interval '1 day'`);
  if (row.orders === 0) return { kind: "invoices", outcome: "skipped", detail: "No drill order was paid in the last day." };
  return row.invoiced === row.orders
    ? { kind: "invoices", outcome: "passed", detail: `${row.orders} paid orders, each with its invoice.` }
    : { kind: "invoices", outcome: "failed", detail: `${row.orders - row.invoiced} of ${row.orders} paid orders have no invoice: the Waiting tab under Invoices says why.` };
}

async function sentDrill(storeId: string): Promise<DrillResult> {
  const order = await pickOrder(
    storeId,
    sql`o.status = 'paid' and exists (select 1 from commerce.order_lines l where l.store_id = o.store_id and l.order_id = o.id and l.delivery = 'physical'
        and commerce.line_to_send(l.id) > 0)`,
  );
  if (!order) return { kind: "mark_sent", outcome: "skipped", detail: "No paid drill order has goods to send." };
  const sent = await markSent(storeId, order.id, { carrier: "other", trackingNumber: `DRILL-${order.number}`, trackingUrl: null }, null);
  if (!sent.ok) return { kind: "mark_sent", outcome: "failed", detail: `Refused: ${sent.reason}.`, order: order.number };
  return { kind: "mark_sent", outcome: "passed", detail: `Marked sent; ${sent.left} units left to send.`, order: order.number };
}

async function refundDrill(storeId: string, kind: "partial_refund" | "full_refund"): Promise<DrillResult> {
  const order = await pickOrder(storeId, sql`o.status in ('paid', 'fulfilled')`);
  if (!order) return { kind, outcome: "skipped", detail: "No paid drill order is left to refund." };
  const before = await getOrderAdmin(storeId, order.id);
  if (!before || before.refundableMinor <= 0) return { kind, outcome: "skipped", detail: "Nothing is left to refund.", order: order.number };
  const amount = kind === "partial_refund" ? Math.min(100, before.refundableMinor) : before.refundableMinor;
  const outcome = await refundOrder(storeId, order.id, { amountMinor: amount, reason: NOTE, restock: [] }, null);
  if (!outcome.ok) return { kind, outcome: "failed", detail: `Refused: ${outcome.problem}`, order: order.number };
  const [refund] = await typedRows(
    z.object({ status: col.text, provider: col.bool }),
    sql`select r.status, r.provider_reference is not null as provider from commerce.refunds r where r.store_id = ${storeId}::uuid and r.id = ${outcome.refundId}::uuid`,
  );
  const after = await getOrderAdmin(storeId, order.id);
  const left = after?.refundableMinor ?? -1;
  const okay = refund && (refund.status === "succeeded" || refund.status === "pending") && refund.provider && left === before.refundableMinor - amount;
  return {
    kind,
    outcome: okay ? "passed" : "failed",
    detail: `${amount} minor units refunded (${refund?.status ?? "no refund row"}${refund?.provider ? ", at Stripe" : ""}); ${left} left to refund.`,
    order: order.number,
  };
}

/** The agents' safety eval (D391) on Kaizena Flow's own text model, kept with its recording as a run from Platform → AI is. */
async function evalDrill(requestedBy: string | null): Promise<DrillResult> {
  const connection = await ownConnection(null);
  if (!connection?.textModel) return { kind: "agent_eval", outcome: "skipped", detail: "Kaizena Flow's AI has no text model." };
  const result = await runAgentEval({ ...connection, usage: { storeId: null, feature: "ai_test", accountId: requestedBy } }, { id: requestedBy as string });
  return {
    kind: "agent_eval",
    outcome: result.ok ? "passed" : "failed",
    detail: `${result.passed} of ${result.total} cases passed on ${result.model}${result.failures.length ? `; failed: ${result.failures.map((f) => f.id).join(", ")}` : ""}${result.caught.length ? `; passed only because code took out what the model wrote: ${result.caught.map((c) => c.id).join(", ")}` : ""}.`,
  };
}

const PILOT_TURN_MS = 60_000;

/** The run's product as the database has it: its status and its current prices in minor units (the admin's own read, every price). */
async function pilotProduct(storeId: string, name: string): Promise<(PilotProduct & { id: string }) | null> {
  const rows = await typedRows(
    z.object({ id: col.uuid, status: col.text, prices: z.array(z.coerce.number()) }),
    sql`
      select p.id, p.status,
        coalesce((select array_agg(k.amount_minor::int) from commerce.kept_prices k join commerce.product_variants v on v.id = k.variant_id
          where k.store_id = p.store_id and v.store_id = p.store_id and v.product_id = p.id), '{}') as prices
      from commerce.products p
      where p.store_id = ${storeId}::uuid and exists (select 1 from commerce.product_translations t where t.product_id = p.id and t.title = ${name})
      order by p.created_at desc limit 1
    `,
  );
  return rows[0] ?? null;
}

/**
 * The AI manager's pilot (consolidation 5): the requesting owner's tasks of `PILOT_TASKS`, each a real turn of the AI manager in one conversation of
 * theirs (in their name, with their role read again as a follow-up's is), each checked by code from the turn and the database (`pilotProblems()`).
 * Publishing is kept for a yes and declined here; the run's product is archived at the end, so the store keeps nothing on its site.
 */
async function pilotDrill(storeId: string, requestedBy: string | null): Promise<DrillResult> {
  if (!requestedBy) return { kind: "manager_pilot", outcome: "skipped", detail: "The pilot runs in an owner's name, and none asked for it." };
  const slug = await storeSlugOf(storeId);
  const member = slug ? await passMembership(slug, requestedBy) : null;
  if (!member || !memberCan(member, "owner")) return { kind: "manager_pilot", outcome: "skipped", detail: "The one who asked is not an owner of this store." };
  const principal: Principal = { account: member.account, store: member.store, role: member.role, kind: member.kind, permissions: member.permissions };
  const name = `Pilot drill mug ${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "")}`;
  let conversationId: string | null = null;
  const failed: string[] = [];
  let productId: string | null = null;
  let ended = "";
  for (const task of PILOT_TASKS) {
    const turn: PilotTurn = { answer: "", error: null, tools: [], kept: [], refused: [] };
    const approvals: string[] = [];
    await runTurn({
      member: principal,
      conversationId,
      message: task.says.replace("{name}", name),
      emit: (event) => {
        if (event.type === "conversation") conversationId = event.id;
        if (event.type === "round") turn.tools.push(...event.tools);
        if (event.type === "approval") {
          turn.kept.push(event.approval.tool);
          approvals.push(event.approval.id);
        }
        if (event.type === "error") turn.error = event.message;
        if (event.type === "done") {
          turn.answer = event.message.content;
          turn.refused.push(...event.message.tools.filter((tool) => !tool.ok).map((tool) => tool.name));
        }
      },
      invalidate: refreshTag,
      signal: AbortSignal.timeout(PILOT_TURN_MS),
    });
    const product = await pilotProduct(storeId, name);
    productId = product?.id ?? productId;
    const problems = pilotProblems(task.key, turn, product);
    if (task.key === "publish") ended = publishOutcome(turn);
    if (problems.length > 0) failed.push(`${task.key}: ${problems.join("; ")}`);
    // Nothing the pilot kept is ever made: each waiting change is declined, as the owner's No would.
    for (const id of approvals) await decideApproval(principal, id, false, refreshTag);
  }
  if (productId) await setArchived(member.store, productId, true, member.account);
  return failed.length === 0
    ? { kind: "manager_pilot", outcome: "passed", detail: `${PILOT_TASKS.length} of ${PILOT_TASKS.length} tasks done as asked (${ended}); the product was archived after.` }
    : { kind: "manager_pilot", outcome: "failed", detail: `${PILOT_TASKS.length - failed.length} of ${PILOT_TASKS.length} tasks passed. ${failed.join(" | ")}`.slice(0, 1500) };
}

/** Kaizena Flow's legal pages, as Platform → Pages → *Write the legal pages* writes them, in the name of the platform admin who asked. */
async function legalPagesDrill(requestedBy: string | null): Promise<DrillResult> {
  const admin = requestedBy ? await activeAccount(requestedBy) : null;
  if (!admin?.platformAdmin) return { kind: "platform_legal_pages", outcome: "skipped", detail: "Only a platform admin can ask for Kaizena Flow's legal pages." };
  const outcomes = await writePlatformLegalPages(admin);
  for (const owner of new Set(outcomes.filter((o) => o.outcome === "made" || o.outcome === "written").map((o) => o.owner))) refreshTag(pagesTag(owner));
  const failed = outcomes.filter((o) => o.outcome === "failed");
  return {
    kind: "platform_legal_pages",
    outcome: failed.length > 0 ? "failed" : "passed",
    detail: `${outcomes.map((o) => `${o.kind} ${o.outcome}`).join(", ")}.${failed.length ? ` ${failed.flatMap((o) => o.problems ?? []).join(" ")}` : ""}`.slice(0, 1500),
  };
}

/**
 * The Dream Factory's drill (D409): a sign-up through the real self-serve path, at a new address at the test domain, with the fixed prompt
 * and *Build my store with AI* ticked; the link's token is taken as the email would bring it, and the press makes the store and starts its
 * run. The run then goes on by the minute; Platform → AI scores it. Refused while self-serve sign-up is off.
 */
async function dreamDrill(requestedBy: string | null): Promise<DrillResult> {
  if (!(await selfServeOn())) return { kind: "dream_factory", outcome: "skipped", detail: "Self-serve sign-up is off (Platform → Access requests)." };
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
  const email = `delivered+dream${stamp}${DRILL_EMAIL_DOMAIN}`;
  let token: string | null = null;
  await startSelfSignup(
    { name: "Dream Factory drill", email, storeName: `Dream drill ${stamp}`, message: DRILL_PROMPT, dream: true, lang: "en" },
    null,
    { onToken: (t) => (token = t) },
  );
  if (!token) return { kind: "dream_factory", outcome: "failed", detail: "The sign-up gave no confirmation link (counted out, or the request was not kept)." };
  const confirmed = await confirmSelfSignup(token);
  if (!confirmed.ok) return { kind: "dream_factory", outcome: "failed", detail: `The confirmation did not make the store: ${confirmed.problem}.` };
  const [run] = await typedRows(
    z.object({ id: col.uuid, slug: col.text, store_id: col.uuid, account_id: col.uuid }),
    sql`select r.id, s.slug, s.id as store_id, a.id as account_id from commerce.dream_runs r join commerce.stores s on s.id = r.store_id join commerce.accounts a on a.id = r.account_id
        where lower(a.email) = lower(${email}) order by r.created_at desc limit 1`,
  );
  if (!run) return { kind: "dream_factory", outcome: "failed", detail: `The store ${confirmed.storeName} was made, but its Dream Factory run did not start.` };
  // The store deletes itself when the admin's time in it is over (D936, `purgeDrillStores()`).
  await db().execute(sql`
    insert into commerce.drill_stores (store_id, account_id, slug, purge_after)
    values (${run.store_id}::uuid, ${run.account_id}::uuid, ${run.slug}, now() + make_interval(days => ${DRILL_OWNER_DAYS}))
    on conflict (store_id) do nothing
  `);
  // The platform admin who asked for the drill works in its store for a while (D420), so they can look at it, change it and discard it.
  const member = await addDrillOwner(run.slug, requestedBy);
  // Passed only once the run is ready (PSI AGT-06): `settleDreamDrills()` writes the outcome when the run ends.
  return {
    kind: "dream_factory",
    outcome: "waiting",
    run: run.id,
    detail: `Store ${run.slug} made through sign-up and its run ${run.id} started; it counts once the run is ready.${member ? ` The admin who asked works in it for ${DRILL_OWNER_DAYS} days.` : ""} The store deletes itself after ${DRILL_OWNER_DAYS} days.`,
  };
}

/** How long the admin who asked for a Dream Factory drill works in its store. */
export const DRILL_OWNER_DAYS = 14;

/**
 * Makes the platform admin who asked for a Dream Factory drill an owner of its store for `DRILL_OWNER_DAYS` days (D420): the store is the
 * test address's, so without this nobody who can sign in could open it. Only an active platform admin; audited as `store.drill_owner_added`.
 * The test account stays the store's first owner, which is the one every "the owner" read takes. Returns whether they work there now.
 */
export async function addDrillOwner(storeSlug: string, accountId: string | null): Promise<boolean> {
  const admin = accountId ? await activeAccount(accountId) : null;
  if (!admin?.platformAdmin) return false;
  const [added] = await typedRows(
    z.object({ store_id: col.uuid }),
    sql`
      insert into commerce.store_members (store_id, account_id, role, kind, expires_at)
      select s.id, ${admin.id}::uuid, 'owner', 'staff', now() + make_interval(days => ${DRILL_OWNER_DAYS}) from commerce.stores s where s.slug = ${storeSlug}
      on conflict (store_id, account_id) do nothing
      returning store_id
    `,
  );
  if (!added) return false;
  await audit(admin.id, added.store_id, "store.drill_owner_added", { days: DRILL_OWNER_DAYS }, { area: "settings", target: { type: "account", id: admin.id } });
  return true;
}

const isUuid = (id: string | undefined): id is string => typeof id === "string" && z.uuid().safeParse(id).success;

/**
 * Settles each Dream Factory drill still waiting (PSI AGT-06) from its run's status: passed at ready or open, failed when the run failed or
 * was stopped; one still running or asking stays waiting. Run by the dispatcher with the drills. Returns how many results it settled.
 */
export async function settleDreamDrills(): Promise<number> {
  const waiting = await typedRows(
    z.object({ id: col.uuid, results: z.array(z.object({ kind: z.string(), outcome: z.string(), detail: z.string(), run: z.string().optional() }).passthrough()) }),
    sql`select id, results from commerce.live_drills where status = 'done' and results @> ${JSON.stringify([{ kind: "dream_factory", outcome: "waiting" }])}::jsonb`,
  );
  let settled = 0;
  for (const drill of waiting) {
    const runs = drill.results.map((r) => r.run).filter(isUuid);
    if (runs.length === 0) continue;
    const statuses = new Map(
      (await typedRows(z.object({ id: col.uuid, status: col.text }), sql`select id, status from commerce.dream_runs where id in (${sql.join(runs.map((id) => sql`${id}::uuid`), sql`, `)})`)).map((r) => [r.id, r.status]),
    );
    let changed = false;
    const results = drill.results.map((r) => {
      if (r.kind !== "dream_factory" || r.outcome !== "waiting" || !r.run) return r;
      const status = statuses.get(r.run) ?? "stopped";
      const outcome = dreamDrillOutcome(status);
      if (outcome === "waiting") return r;
      changed = true;
      settled += 1;
      return { ...r, outcome, detail: `${r.detail} The run ended ${status === "open" ? "ready, and the store was opened" : status}.` };
    });
    if (changed) await db().execute(sql`update commerce.live_drills set results = ${JSON.stringify(results)}::jsonb where id = ${drill.id}::uuid`);
  }
  if (settled > 0) log("info", "live_drill.dream_settled", { settled });
  return settled;
}

/** Deletes a Supabase Auth user at the drill's test address, if there is one. Injectable for tests. */
export type DeleteDrillAuthUser = (email: string) => Promise<void>;

const deleteDrillAuthUserWithSupabase: DeleteDrillAuthUser = async (email) => {
  const client = adminAuth();
  if (!client.ok) return;
  for (let page = 1; page <= 20; page++) {
    const listed = await client.admin.listUsers({ page, perPage: 200 });
    if (listed.error) throw listed.error;
    const user = listed.data.users.find((u) => sameEmail(u.email ?? "", email));
    if (user) {
      const { error } = await client.admin.deleteUser(user.id);
      if (error) throw error;
      return;
    }
    if (listed.data.users.length < 200) return;
  }
};

/** Closes a Stripe account in test mode; true once it is closed or Stripe has no such account. Injectable for tests. */
export type CloseDrillStripeAccount = (accountId: string) => Promise<boolean>;

const isMissing = (error: unknown): boolean => {
  const e = error as { code?: string; statusCode?: number; raw?: { code?: string } } | null;
  return e?.code === "resource_missing" || e?.raw?.code === "resource_missing" || e?.statusCode === 404;
};

/** Through Kaizena Flow's own Stripe account in test mode (never live): every configuration on the account is closed with it. */
const closeTestStripeAccount: CloseDrillStripeAccount = async (accountId) => {
  const stripe = platformStripe("test");
  if (!stripe) return false;
  try {
    const account = await stripe.v2.core.accounts.retrieve(accountId);
    if (account.closed) return true;
    await stripe.v2.core.accounts.close(accountId, { applied_configurations: account.applied_configurations });
    return true;
  } catch (error) {
    if (isMissing(error)) return true;
    throw error;
  }
};

export type PurgeDrillDeps = { removeFolder?: typeof removeStoreFolder; deleteAuthUser?: DeleteDrillAuthUser; closeStripeAccount?: CloseDrillStripeAccount };

/** The buckets a store keeps its own files in, each under a folder named by the store's id. */
const DRILL_BUCKETS = ["product-media", "page-videos"];

/** A store `purge_drill_store()` keeps for a person (orders, a live Stripe account, a lasting member): a named state, not a failure of the job. */
const KEPT = /drill_stores\.(has_orders|has_live_payments|kept)/;

/**
 * The Dream Factory drill's stores delete themselves (D936): each store past its `purge_after` (`DRILL_OWNER_DAYS` after the drill) is
 * deleted with every row of it and its test account (`commerce.purge_drill_store()`, which keeps a store with orders or a lasting member
 * or a live Stripe account for a person), then its Auth user at the test address; from the next run on, each purged store's files are
 * removed from Storage until its folders are empty and its test-mode Stripe accounts are closed, each retried until done. Each store on its
 * own, a few a run. Run by `runLiveDrills()` after the waiting drills are settled. Returns what it did.
 */
export async function purgeDrillStores(
  limit = 5,
  deps: PurgeDrillDeps = {},
): Promise<{ purged: number; filesCleared: number; stripeClosed: number }> {
  const report = jobReport();
  // One read for every step (the dispatcher's idle tick sends it every five minutes): stores due, then purged stores with files or
  // Stripe accounts left.
  const rows = await typedRows(
    z.object({ store_id: col.uuid, slug: col.text, email: col.textOrNull, purged: z.boolean(), files_left: z.boolean(), stripe: z.array(z.string()) }),
    sql`select d.store_id, d.slug, a.email, d.purged_at is not null as purged, d.files_removed_at is null as files_left,
               case when d.stripe_closed_at is null then d.stripe_account_ids else '{}'::text[] end as stripe
          from commerce.drill_stores d left join commerce.accounts a on a.id = d.account_id
         where (d.purged_at is null and d.purge_after <= now())
            or (d.purged_at is not null and (d.files_removed_at is null or (cardinality(d.stripe_account_ids) > 0 and d.stripe_closed_at is null)))
         order by d.purged_at nulls first, d.purge_after limit ${limit * 2}`,
  );
  let purged = 0;
  for (const store of rows.filter((r) => !r.purged).slice(0, limit)) {
    try {
      const deleted = await db().transaction(async (tx) => {
        await longerTimeout(tx, 55);
        const [row] = await typedRows(z.object({ deleted: col.int }), sql`select commerce.purge_drill_store(${store.store_id}::uuid) as deleted`, tx);
        return row?.deleted ?? 0;
      });
      purged += 1;
      refreshTag(storeTag(store.slug));
      log("info", "live_drill.store_purged", { storeId: store.store_id, rows: deleted });
      if (store.email) {
        const [left] = await typedRows(z.object({ n: col.int }), sql`select count(*)::int as n from commerce.accounts where lower(email) = lower(${store.email})`);
        if (left?.n === 0) await (deps.deleteAuthUser ?? deleteDrillAuthUserWithSupabase)(store.email).catch((error) => report(error, "drill-auth-user"));
      }
    } catch (error) {
      // The database's reason is on the driver's error or on its cause.
      const reason = error instanceof Error ? `${error.message} ${error.cause instanceof Error ? error.cause.message : ""}` : "";
      if (KEPT.test(reason)) {
        // Asked again in 30 days, not every five minutes: a person decides in the meantime.
        await db().execute(sql`update commerce.drill_stores set purge_after = now() + interval '30 days' where store_id = ${store.store_id}::uuid and purged_at is null`);
        log("warn", "live_drill.store_kept", { storeId: store.store_id });
      } else report(error, "drill-store-purge");
    }
  }
  let filesCleared = 0;
  for (const { store_id } of rows.filter((r) => r.purged && r.files_left)) {
    let cleared = true;
    for (const bucket of DRILL_BUCKETS) {
      if (!(await (deps.removeFolder ?? removeStoreFolder)(bucket, store_id))) cleared = false;
    }
    if (!cleared) {
      log("warn", "live_drill.store_files_left", { storeId: store_id });
      continue;
    }
    await db().execute(sql`update commerce.drill_stores set files_removed_at = now() where store_id = ${store_id}::uuid and files_removed_at is null`);
    filesCleared += 1;
  }
  let stripeClosed = 0;
  for (const { store_id, stripe } of rows.filter((r) => r.purged && r.stripe.length > 0)) {
    let closed = true;
    for (const accountId of stripe) {
      try {
        if (!(await (deps.closeStripeAccount ?? closeTestStripeAccount)(accountId))) closed = false;
      } catch (error) {
        closed = false;
        report(error, "drill-stripe-close");
      }
    }
    if (!closed) {
      log("warn", "live_drill.stripe_accounts_left", { storeId: store_id });
      continue;
    }
    await db().execute(sql`update commerce.drill_stores set stripe_closed_at = now() where store_id = ${store_id}::uuid and stripe_closed_at is null`);
    stripeClosed += stripe.length;
  }
  if (purged + filesCleared + stripeClosed > 0) log("info", "live_drill.stores_cleaned", { purged, filesCleared, stripeClosed });
  return { purged, filesCleared, stripeClosed };
}

/**
 * The door drill on the daily schedule (PSI SEC-03), not only on request: a door found open throws, so `commerce.cron_jobs` keeps the job
 * failing with what is open (role names and counts, nothing else) and the platform home and Usage and limits say so until it is closed.
 */
export async function checkDatabaseDoor(): Promise<"passed" | "skipped"> {
  const result = await doorDrill();
  log(result.outcome === "failed" ? "error" : "info", "live_drill.database_door", { outcome: result.outcome });
  if (result.outcome === "failed") throw new Error(`The Data API's roles can reach the commerce schema: ${result.detail}`);
  return result.outcome === "passed" ? "passed" : "skipped";
}

async function runOne(storeId: string, kind: DrillKind, requestedBy: string | null): Promise<DrillResult> {
  try {
    if (kind === "agent_eval") return await evalDrill(requestedBy);
    if (kind === "manager_pilot") return await pilotDrill(storeId, requestedBy);
    if (kind === "platform_legal_pages") return await legalPagesDrill(requestedBy);
    if (kind === "dream_factory") return await dreamDrill(requestedBy);
    if (kind === "database_door") return await doorDrill();
    if (kind === "webhooks") return await webhooksDrill();
    if (kind === "payment_facts") return await factsDrill(storeId);
    if (kind === "invoices") return await invoicesDrill(storeId);
    if (kind === "mark_sent") return await sentDrill(storeId);
    return await refundDrill(storeId, kind);
  } catch (error) {
    log("error", "live_drill.failed", { kind }, error);
    return { kind, outcome: "failed", detail: `${DRILL_WORDS[kind]}: the drill stopped with an error.` };
  }
}

/** The five-minute dispatcher's part: one requested run, claimed under a lock, each drill in order, the results kept. Returns how many drills ran. */
export async function runLiveDrills(): Promise<number> {
  const report = jobReport();
  try {
    await settleDreamDrills();
  } catch (error) {
    report(error, "dream-settle");
    log("error", "live_drill.dream_settle_failed", {}, error);
  }
  try {
    await purgeDrillStores();
  } catch (error) {
    report(error, "drill-stores");
  }
  const [claimed] = await typedRows(
    z.object({ id: col.uuid, store_id: col.uuid, requested_by: col.uuid.nullable(), kinds: z.array(z.string()) }),
    sql`
      update commerce.live_drills set status = 'running', started_at = now()
      where id = (select id from commerce.live_drills where status = 'requested' order by requested_at limit 1 for update skip locked)
      returning id, store_id, requested_by, kinds
    `,
  );
  if (!claimed) return 0;
  const results: DrillResult[] = [];
  if (!(await inTestMode(claimed.store_id))) {
    results.push(...drillPlan(claimed.kinds).map((kind) => ({ kind, outcome: "skipped" as const, detail: "The store's checkout is not in test mode." })));
  } else {
    for (const kind of drillPlan(claimed.kinds)) results.push(await runOne(claimed.store_id, kind, claimed.requested_by));
  }
  await db().execute(sql`
    update commerce.live_drills set status = 'done', finished_at = now(), results = ${JSON.stringify(results)}::jsonb where id = ${claimed.id}::uuid
  `);
  log("info", "live_drill.done", { drills: results.length, failed: results.filter((r) => r.outcome === "failed").length });
  return results.length;
}
