import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db/client";
import { USAGE_METRICS } from "@/lib/usage-labels";
import { formatLimit, formatUsage } from "@/lib/usage-format";
import { safeClientName } from "@/lib/oauth";
import { ADMIN_PAGES, findPages, pageHref, pageName, pageOffered, pageParams, type SiteFlags } from "@/lib/admin-map";
import { groupUsage, summarizeUsage, withOwner } from "@/lib/ai-usage";
import { ASSISTANT_SKILLS } from "@/lib/assistant-skills";
import {
  MANAGER_TOOLS_BY_NAME,
  PLATFORM_TOOLS_BY_NAME,
  type ManagerToolInput,
  type ManagerToolName,
  type PlatformToolInput,
  type PlatformToolName,
} from "@/lib/manager-tools";
import { formatMoney } from "@/lib/money";
import { referralUrl } from "@/lib/referrals";
import { readToolInput } from "@/lib/owner-tools";
import { can, type PermissionHolder } from "@/lib/permissions";
import { saysYes } from "@/lib/speech-text";
import { siteUrl } from "@/lib/site";

import { deleteSkill, findSkill, saveSkill, skillForUse } from "./assistant-saved-skills";
import { platformUsage, storeUsageLines } from "./usage";
import type { AiConnection } from "./ai";
import { platformSupportOverviewTool } from "./support-manager-tools";
import { countStoresWithOwnAi } from "./ai";
import { usageRows } from "./ai-usage";
import { NEVER_KEPT, keepMemory, memoriesFor, deleteMemory } from "./assistant-memory";
import { audit, type Account } from "./auth";
import { getStoreBilling, listPlans, listStoreBilling } from "./billing";
import { listEmails } from "./email";
import { cancelFollowUpTool, followUpTool, listFollowUpsTool } from "./follow-ups";
import {
  answerQuestionTool,
  dropGoalTool,
  getPlanTool,
  listGoalsTool,
  listPlansTool as listAutopilotPlansTool,
  makePlanTool,
  pausePlanTool,
  revisePlanTool,
  setGoalTool,
  stopPlanTool,
} from "./autopilot-tools";
import { OwnerToolError } from "./owner-tool-error";
import { extensionOffersTool } from "./extension-offers";
import { platformPriceGateNeeded, platformPricingFacts, preflightPlatformPrice, setPlatformPriceTool } from "./price-tuning";
import { planReminderStats } from "./plan-reminders";
import { ensureBillingEvents } from "./referral-billing";
import { getReferralSettings, listReferrers, referralTotals, referrerOverview, REFERRALS_TAG, saveReferralSettings } from "./referrals";
import { approveAccessRequest, declineAccessRequest, listAccessRequests } from "./platform";
import { getPlatformCustomer, listPlatformCustomers } from "./platform-customers";
import { explainAbTest, listAbTests } from "./platform-experiment-tools";
import { lockForTool, lockResults } from "./lock-results";
import { listPages } from "./pages";
import {
  buildPageTool,
  editPageTool,
  getMenusTool,
  getPageTool,
  listPageBuildsTool,
  cancelPageBuildTool,
  platformSiteGateNeeded,
  preflightPlatformSiteTool,
  publishPageTool,
  saveMenuTool,
  setHeaderFooterTool,
  draftHeaderFooterTool,
  chooseHeaderFooterTool,
  setPagePlaceTool,
} from "./site-tools";
import { compareOptionsTool, listResearchNotesTool, readWebPageTool, saveResearchNoteTool, searchWebTool } from "./research-tools";
import { getBrandTool, makeBrandMarksTool, setBrandTool } from "./brand-tools";
import { changeFormTool, formResponsesTool, listFormsTool, makeFormTool, placeFormTool } from "./form-tools";
import { getStore, type Store } from "./stores";
import { platformModes } from "./stripe";
import { sameEmail } from "@/lib/email-address";

type Row = Record<string, unknown>;

/**
 * What the AI manager's own tools do (D103): guide through the admin
 * (find and open pages), load skills, and keep and use memories; and, on
 * the platform, Kaizen's own reads and the access-request decisions.
 */

export type ManagerContext = {
  account: Account;
  /** The store it works in; null on the platform. */
  store: Store | null;
  flags: SiteFlags;
  /** Whose role the store tools are held to (`holderOfPrincipal()`); none: an owner's run. */
  holder?: PermissionHolder;
  connection: AiConnection | null;
  /** Tells the person's browser to open a page. */
  navigate: (href: string, label: string) => void;
  invalidate: (tag: string) => void;
  /** The turn being answered, for deciding kept changes in words (D104); none outside a turn. */
  turn?: {
    conversationId: string;
    /** What the person said in this turn. */
    said: string;
    startedAt: Date;
    /** Runs the person's answer (`decideApproval()`), reporting it to their browser. */
    decide: (approvalId: string, approve: boolean) => Promise<{ status: string; outcome: string | null } | null>;
  };
  /** A follow-up's turn (`src/server/follow-up-runner.ts`): nobody is there, so it sets no further follow-up. */
  scheduled?: boolean;
  /** A step of a plan the autopilot runs (D309): its tools, the owner's levels, and what it was told to tell. */
  autopilot?: import("./owner-assistant").AutopilotTurn;
  /** A turn an outside assistant asked for through the owner MCP (D96, D439): see `OutsideAsker`. */
  outside?: OutsideAsker;
};

/**
 * An outside assistant asking the store's AI manager through the owner MCP (D96, D439): Kaizen Life's, or one connected through Kaizena
 * Flow's authorization server (`via: "oauth"`, with its grant). `client` names it on what is kept for a yes and in the notice, as
 * `safeClientName()` leaves it; `propose` is a grant's *Read and propose changes*, under which every change to the store waits for a yes;
 * `grantId` is kept on what it asks for, which ends with the grant. Its words never decide a kept change: only the person, in the admin.
 */
export type OutsideAsker = { client: string; propose: boolean } & ({ via: "kaizen-life" } | { via: "oauth"; grantId: string });

const fail = (message: string): never => {
  throw new OwnerToolError(message);
};

const area = (ctx: ManagerContext) => (ctx.store ? "store" : "platform");

// Guiding ------------------------------------------------------------------------------------

function describe(ctx: ManagerContext, page: (typeof ADMIN_PAGES)[number]) {
  // A store's Work screens take the store (D123); in a store's assistant it is the one in hand.
  const params = pageParams(page).filter((name) => !(name === "store" && ctx.store));
  return {
    id: page.id,
    title: pageName(page),
    group: page.group,
    what: page.what,
    ...(page.tasks && { can_do: page.tasks }),
    ...(params.length === 0 ? { href: pageHref(page, {}, ctx.store?.slug) } : { needs: params }),
  };
}

async function findAdminPage(ctx: ManagerContext, { question }: ManagerToolInput<"find_admin_page">) {
  // The pages' Norwegian words come when asked, so the admin entries that reach the manager's tools do not carry them (admin-text-reach).
  const { PAGES_WORDS } = await import("@/lib/admin-words/pages");
  const pages = findPages(area(ctx), question, PAGES_WORDS.nb, ctx.flags);
  if (pages.length === 0) return { found: [], note: "No page matches. The map in your instructions lists every section." };
  return { found: pages.map((page) => describe(ctx, page)) };
}

async function openAdminPage(ctx: ManagerContext, { page: id, params }: ManagerToolInput<"open_admin_page">) {
  const page = ADMIN_PAGES.find((p) => p.id === id && (p.area === area(ctx) || p.area === "account"));
  if (!page) return fail(`There is no page "${id}". Use find_admin_page.`);
  if (!pageOffered(page, ctx.flags)) return fail(`${pageName(page)} is not available here${page.needs === "owner" ? ": it is for owners" : ": its feature is off (Features)"}.`);
  const href = pageHref(page, params, ctx.store?.slug);
  if (!href) return fail(`${pageName(page)} needs ${pageParams(page).join(", ")}: look it up first.`);
  ctx.navigate(href, pageName(page));
  return { opened: href, title: pageName(page), note: "The page is opening for them. Say what to do there in a line or two." };
}

async function useSkill(ctx: ManagerContext, { skill }: ManagerToolInput<"use_skill">) {
  const found = ASSISTANT_SKILLS.find((s) => s.id === skill && s.area === area(ctx));
  if (found) return { skill: found.id, title: found.title, steps: found.steps };
  // A skill the person saved, or one an owner shared with the store (D350): words only, the turn's tools and gates unchanged.
  const saved = await findSkill({ accountId: ctx.account.id, storeId: ctx.store?.id ?? null }, skill);
  if (!saved) return fail(`There is no skill "${skill}" here. The list is in your instructions.`);
  return { ...skillForUse(saved), note: "Their own words: follow them with the tools you have here, and what needs their yes still waits for it." };
}

/** Whether the person owns the store (sharing a skill with it is an owner's). */
const ownsStore = (ctx: ManagerContext) => Boolean(ctx.store) && can(ctx.holder ?? { role: "owner" }, "owner");

async function saveSkillTool(ctx: ManagerContext, { skill, title, when, steps }: ManagerToolInput<"save_skill">) {
  const person = { accountId: ctx.account.id, storeId: ctx.store?.id ?? null, owner: ownsStore(ctx) };
  const existing = skill ? await findSkill(person, skill) : null;
  if (skill && (!existing || !existing.mine)) return fail(`There is no skill "${skill}" of theirs here.`);
  const saved = await saveSkill(person, { id: existing?.id, title, when, steps: steps.join("\n") });
  if (!saved.ok) return fail(saved.problem);
  return { done: existing ? "Changed the skill." : "Saved the skill.", skill: saved.skill.key, title: saved.skill.title };
}

async function deleteSkillTool(ctx: ManagerContext, { skill }: ManagerToolInput<"delete_skill">) {
  const person = { accountId: ctx.account.id, storeId: ctx.store?.id ?? null, owner: false };
  return (await deleteSkill(person, { key: skill })) ? { done: "Deleted the skill." } : fail(`There is no skill "${skill}" of theirs here.`);
}

// Memory ----------------------------------------------------------------------------------

async function rememberTool(ctx: ManagerContext, { content, kind, everywhere }: ManagerToolInput<"remember">) {
  if (NEVER_KEPT.some((pattern) => pattern.test(content))) return fail("That looks like contact details, a secret or a number that names someone: it is not kept.");
  const kept = await keepMemory({
    accountId: ctx.account.id,
    storeId: everywhere || !ctx.store ? null : ctx.store.id,
    kind,
    content,
    source: "told",
    connection: ctx.connection,
  });
  return { done: kept.merged ? "Updated what I knew." : "Remembered.", id: kept.id };
}

async function forgetTool(ctx: ManagerContext, { memory }: ManagerToolInput<"forget">) {
  return (await deleteMemory(ctx.account.id, memory)) ? { done: "Forgotten." } : fail("There is no such memory.");
}

async function recallTool(ctx: ManagerContext, { query }: ManagerToolInput<"recall">) {
  const found = await memoriesFor(ctx.account.id, ctx.store?.id ?? null, query, ctx.connection, 10);
  return found.map((m) => ({ id: m.id, kind: m.kind, content: m.content, about: m.storeName ?? "everywhere" }));
}

// Answers in words (D104) --------------------------------------------------------------------

/**
 * A change kept for approval, answered in words: only one of this
 * conversation's, asked for before this message, and approved only when
 * the message plainly says yes (`saysYes()`), whatever the model thinks.
 */
async function decideApprovalTool(ctx: ManagerContext, { approval, approve }: ManagerToolInput<"decide_approval">) {
  const turn = ctx.turn;
  if (!turn) return fail("Answers are given with the buttons here.");
  if (ctx.scheduled) return fail("They are not here: a change waits for their own answer.");
  // An outside assistant's words are not the person's yes (D439): a kept change is answered in Kaizena Flow's admin only.
  if (ctx.outside) return fail(`A change waits for the person's own answer in Kaizena Flow's admin; ${safeClientName(ctx.outside.client)} cannot give it.`);
  const [row] = await db().execute<Row>(sql`
    select summary, status, created_at from commerce.assistant_approvals
    where id = ${approval}::uuid and conversation_id = ${turn.conversationId}::uuid and account_id = ${ctx.account.id}::uuid
      and ${ctx.store ? sql`store_id = ${ctx.store.id}::uuid` : sql`store_id is null`}
  `);
  if (!row) return fail("There is no such change waiting in this conversation.");
  if (row.status !== "pending") return fail(`That change is already ${String(row.status)}.`);
  if (new Date(String(row.created_at)) >= turn.startedAt) return fail("They have not seen this change yet: ask them first.");
  if (approve && !saysYes(turn.said)) return fail("Their message is not a plain yes: ask them to confirm, or they can use the button.");
  const decided = await turn.decide(approval, approve);
  if (!decided) return fail("That change was already decided.");
  return approve
    ? { done: decided.status === "failed" ? `It could not be done: ${decided.outcome ?? ""}` : (decided.outcome ?? "Done."), what: String(row.summary) }
    : { done: "Declined; nothing was done.", what: String(row.summary) };
}

// Referrals (D131) ----------------------------------------------------------------------------

/** The person's own referral overview, in words and figures worked out in code (amounts per currency, never added). */
async function getMyReferrals(ctx: ManagerContext) {
  const o = await referrerOverview(ctx.account, 10);
  if (!o.code) {
    return { program_on: o.enabled, note: o.enabled ? "They own no store yet, so they have no referral link." : "The referral program is not running.", page: "/admin/account/referrals" };
  }
  return {
    program_on: o.enabled,
    blocked: o.blocked,
    link: referralUrl(siteUrl(), o.code),
    code: o.code,
    terms: `${percent(o.settings.commissionBps)} of the fees a referred store pays Kaizena Flow for ${o.settings.months} months, as credit on their own Kaizena Flow invoices; usable ${o.settings.pendingDays} days after the fee is paid`,
    visits: o.visits,
    asked_for_a_store: o.signedUp,
    stores: o.stores.map((s) => ({
      store: s.storeName,
      status: s.status,
      opened: s.since.slice(0, 10),
      earns_until: s.until.slice(0, 10),
      earned: s.earned.map((e) => money(e.minor, e.currency)),
    })),
    credit: o.balances.map((b) => ({
      currency: b.currency,
      usable: money(b.availableMinor, b.currency),
      waiting: money(b.pendingMinor, b.currency),
      next_usable: b.pendingAt?.slice(0, 10) ?? null,
    })),
    latest: o.entries.slice(0, 5).map((e) => ({ date: e.createdAt.slice(0, 10), what: e.note, amount: money(e.amountMinor, e.currency) })),
    page: "/admin/account/referrals",
  };
}

type Handler = (ctx: ManagerContext, input: never) => Promise<unknown>;

const MANAGER_HANDLERS: Record<ManagerToolName, Handler> = {
  get_my_referrals: getMyReferrals,
  extension_offers: extensionOffersTool,
  // Gated (`plan`): the person's yes starts the trial (`decideApproval()` through `startTrialOnYes()`).
  start_extension_trial: async () => fail("This needs the person's approval first."),
  find_admin_page: findAdminPage,
  open_admin_page: openAdminPage,
  use_skill: useSkill,
  save_skill: saveSkillTool,
  delete_skill: deleteSkillTool,
  remember: rememberTool,
  forget: forgetTool,
  recall: recallTool,
  decide_approval: decideApprovalTool,
  follow_up: followUpTool,
  list_follow_ups: listFollowUpsTool,
  cancel_follow_up: cancelFollowUpTool,
  // Gated (`send`): never run from the model; the approval runs it (`decideApproval()` in owner-assistant.ts).
  contact_kaizen_support: async () => fail("This needs the person's approval first."),
  set_goal: setGoalTool,
  list_goals: listGoalsTool,
  drop_goal: dropGoalTool,
  make_autopilot_plan: makePlanTool,
  revise_autopilot_plan: revisePlanTool,
  // Gated (`plan`): the person's yes starts the version they were shown (`decideApproval()` through `startPlanNow()`).
  start_autopilot_plan: async () => fail("This needs the person's approval first."),
  resume_autopilot_plan: async () => fail("This needs the person's approval first."),
  pause_autopilot_plan: pausePlanTool,
  stop_autopilot_plan: stopPlanTool,
  get_autopilot_plan: getPlanTool,
  list_autopilot_plans: listAutopilotPlansTool,
  answer_autopilot_question: answerQuestionTool,
};

export async function runManagerTool(ctx: ManagerContext, name: string, raw: unknown): Promise<unknown> {
  const tool = MANAGER_TOOLS_BY_NAME[name];
  if (!tool) return fail(`There is no tool called ${name}.`);
  const input = readToolInput(tool, raw);
  if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
  return MANAGER_HANDLERS[name as ManagerToolName](ctx, input.input as never);
}

// The platform ------------------------------------------------------------------------------

const money = (minor: number, currency: string) => formatMoney(minor, currency.toUpperCase(), "en-GB");
const percent = (bps: number) => `${(bps / 100).toLocaleString("en-GB", { maximumFractionDigits: 2 })} %`;

async function platformOverview() {
  const [[counts], plans, ownAi] = await Promise.all([
    db().execute<Row>(sql`
      select
        count(*) filter (where s.status = 'active')::int as open,
        count(*) filter (where s.status = 'setup')::int as in_setup,
        count(*) filter (where s.status not in ('active', 'setup', 'closed'))::int as other,
        (select count(*)::int from commerce.store_plans b join commerce.stores d on d.id = b.store_id and not d.demo where b.status in ('active', 'trialing')) as on_plan,
        (select count(*)::int from commerce.store_plans b join commerce.stores d on d.id = b.store_id and not d.demo where b.status in ('past_due', 'unpaid')) as plan_overdue,
        (select count(*)::int from commerce.access_requests r where r.status = 'pending') as requests_waiting
      from commerce.stores s where not (s.is_template or s.starter or s.sandbox or s.house or s.workspace or s.demo)
    `),
    listPlans(),
    countStoresWithOwnAi(),
  ]);
  return {
    stores: { open: Number(counts.open), in_setup: Number(counts.in_setup), other: Number(counts.other) },
    stores_on_a_plan: Number(counts.on_plan),
    plans_overdue: Number(counts.plan_overdue),
    access_requests_waiting: Number(counts.requests_waiting),
    plans: plans.filter((p) => p.active).map((p) => ({ name: p.name, stores: p.stores })),
    stores_with_their_own_ai: ownAi,
  };
}

async function listRequests(_ctx: ManagerContext, { status }: PlatformToolInput<"list_access_requests">) {
  const rows = await listAccessRequests();
  return rows
    .filter((r) => status === "all" || r.status === "pending")
    .map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      store_name: r.storeName,
      message: r.message.slice(0, 500),
      status: r.status,
      asked: r.createdAt,
      store: r.storeSlug,
      has_account: r.hasAccount,
    }));
}

async function findRequest(ref: string) {
  const rows = await listAccessRequests();
  const found = rows.find((r) => r.id === ref || sameEmail(r.email, ref));
  if (!found) return fail(`No access request "${ref}". Use list_access_requests.`);
  if (found.status !== "pending") return fail(`${found.email}'s request is already ${found.status}.`);
  return found;
}

async function approveRequest(ctx: ManagerContext, { request, slug, store_name }: PlatformToolInput<"approve_access_request">) {
  const found = await findRequest(request);
  const result = await approveAccessRequest(ctx.account, found.id, slug, store_name || found.storeName, siteUrl());
  if (!result.ok) return fail(result.problems.join(" "));
  await audit(ctx.account.id, null, "platform.assistant.approve_access_request", { request: found.id, slug });
  return { done: `Approved: the store is at /s/${result.slug}${result.invited ? `, and ${result.email} got a sign-in link` : ", but the sign-in email could not be sent"}.` };
}

async function declineRequest(ctx: ManagerContext, { request }: PlatformToolInput<"decline_access_request">) {
  const found = await findRequest(request);
  await declineAccessRequest(ctx.account, found.id);
  await audit(ctx.account.id, null, "platform.assistant.decline_access_request", { request: found.id });
  return { done: `Declined ${found.email}'s request.` };
}

/**
 * What a demo store is, said where the AI manager meets one (D1045): on the store's row, so the platform's prompt stays as it was. The
 * platform's figures (platform_overview, the briefing) already leave demo stores out.
 */
const DEMO_NOTE = "A demo store: its figures are not a real business's. The platform's figures leave it out; never count it as a customer or add it to the real stores' figures.";

async function listStores(_ctx: ManagerContext, { search, limit }: PlatformToolInput<"list_stores">) {
  const q = search?.toLowerCase() ?? "";
  const rows = await listStoreBilling();
  return rows
    .filter((s) => !q || [s.name, s.slug, s.ownerEmail ?? ""].some((v) => v.toLowerCase().includes(q)))
    .slice(0, limit)
    .map((s) => ({
      store: s.slug,
      name: s.name,
      owner: s.ownerEmail,
      plan: s.planName ?? "none",
      plan_status: s.status,
      fee: percent(s.feeBps),
      ...(s.demo ? { demo: DEMO_NOTE } : {}),
      admin: `/admin/platform/stores/${s.slug}`,
    }));
}

async function getStoreTool(_ctx: ManagerContext, { store: slug }: PlatformToolInput<"get_store">) {
  const store = await getStore(slug);
  if (!store) return fail(`No store at ${slug}.`);
  const [billing, [counts]] = await Promise.all([
    getStoreBilling(store.id),
    db().execute<Row>(sql`
      select (select count(*)::int from commerce.products where store_id = ${store.id}::uuid and status = 'active') as products,
        (select count(*)::int from commerce.orders where store_id = ${store.id}::uuid and status in ('paid', 'fulfilled', 'closed') and copied_from is null) as orders
    `),
  ]);
  return {
    store: store.slug,
    name: store.name,
    status: store.status,
    countries: store.markets.map((m) => m.code),
    payments: store.paymentsOn ? (store.paymentsTest ? "test mode" : "live") : "off",
    products_on_sale: Number(counts.products),
    paid_orders: Number(counts.orders),
    plan: billing?.planName ?? "none",
    plan_status: billing?.status ?? null,
    plan_price: billing?.price ? `${money(billing.price.amountMinor, billing.price.currency)} per ${billing.price.interval}` : null,
    renews: billing?.currentPeriodEnd ?? null,
    ending: billing?.cancelAtPeriodEnd ?? false,
    fee: billing ? percent(billing.feeBps) : null,
    discount: billing?.discount?.code ?? null,
    owner: billing?.ownerEmail ?? null,
    ...(store.demo ? { demo: DEMO_NOTE } : {}),
    admin: `/admin/platform/stores/${store.slug}`,
  };
}

async function listPlansTool() {
  const plans = await listPlans();
  return plans.map((p) => ({
    name: p.name,
    active: p.active,
    fee: percent(p.saleFeeBps),
    stores: p.stores,
    prices: p.prices.filter((x) => x.active).map((x) => `${money(x.amountMinor, x.currency)} per ${x.interval}`),
  }));
}

async function listOwners(_ctx: ManagerContext, { search, limit }: PlatformToolInput<"list_owners">) {
  const rows = await listPlatformCustomers({ q: search ?? "", limit });
  return rows.map((o) => ({
    id: o.id,
    name: o.name,
    email: o.email,
    since: o.createdAt,
    stores: o.stores.map((s) => ({ store: s.slug, role: s.role, plan: s.planName ?? "none", plan_status: s.status })),
    admin: `/admin/platform/customers/${o.id}`,
  }));
}

async function getOwner(_ctx: ManagerContext, { owner }: PlatformToolInput<"get_owner">) {
  let id = /^[0-9a-f-]{36}$/i.test(owner) ? owner : null;
  if (!id) id = (await listPlatformCustomers({ q: owner, limit: 1 }))[0]?.id ?? null;
  const found = id ? await getPlatformCustomer(id) : null;
  if (!found) return fail(`No owner "${owner}". Use list_owners.`);
  return {
    name: found.name,
    email: found.email,
    platform_admin: found.platformAdmin,
    stores: found.stores.map((s) => ({ store: s.slug, role: s.role, plan: s.planName ?? "none", plan_status: s.status, renews: s.currentPeriodEnd })),
    unfinished_plan_checkouts: found.unpaidPlans.map((u) => ({ store: u.storeSlug, plan: u.planName, since: u.capturedAt, reminders: u.remindersSent })),
    admin: `/admin/platform/customers/${found.id}`,
  };
}

async function planReminders() {
  return { period: "all time", ...(await planReminderStats()) };
}

async function listPlatformEmails(_ctx: ManagerContext, { failed_only, limit }: PlatformToolInput<"list_platform_emails">) {
  const rows = await listEmails({ limit: failed_only ? 200 : limit });
  return rows
    .filter((e) => !failed_only || ["failed", "bounced", "complained"].includes(e.status))
    .slice(0, limit)
    .map((e) => ({ what: e.kind, to: e.to, subject: e.subject, store: e.storeName ?? "Kaizena Flow", status: e.status, error: e.error, sent: e.createdAt }));
}

/** `store_usage` (D314): one store's lines against its limits, or the month's top stores by a metric, figures written in code. */
async function storeUsageTool(_ctx: ManagerContext, { store, top, limit }: PlatformToolInput<"store_usage">) {
  if (store) {
    const found = await getStore(store);
    if (!found) return fail("No store has that address.");
    const lines = await storeUsageLines(found.id);
    return {
      store: found.name,
      lines: lines.map((l) => ({
        what: USAGE_METRICS[l.metric],
        used: l.measured ? formatUsage(l.metric, l.used) : "not measured yet",
        limit: l.limit === null ? "no limit" : formatLimit(l.key, l.limit),
        state: !l.measured ? "not measured" : { ok: "fine", near: "close to the limit", reached: "used up", over: "over the limit" }[l.state],
      })),
      link: `/admin/platform/stores/${found.slug}`,
    };
  }
  const rows = (await platformUsage(new Date().toISOString().slice(0, 7))).filter((r) => r.storeId);
  const ranked = rows.sort((a, b) => (b.values[top] ?? 0) - (a.values[top] ?? 0)).slice(0, limit);
  return {
    month: "this calendar month (UTC)",
    by: USAGE_METRICS[top],
    stores: ranked.map((r) => ({ store: r.name, address: r.slug, plan: r.plan ?? "no plan", used: r.values[top] === undefined ? "not measured" : formatUsage(top, r.values[top] ?? 0) })),
    link: "/admin/platform/capacity",
  };
}

async function platformAiUsage(_ctx: ManagerContext, { days, store, owner }: PlatformToolInput<"platform_ai_usage">) {
  let storeId: string | null = null;
  let ownedBy: string | null = null;
  if (store) {
    const found = await getStore(store);
    if (!found) return fail(`No store at ${store}.`);
    storeId = found.id;
  }
  if (owner) {
    const [account] = await db().execute<Row>(sql`select id from commerce.accounts where lower(email) = lower(${owner})`);
    if (!account) return fail(`No account with the email ${owner}.`);
    ownedBy = String(account.id);
  }
  const rows = await usageRows({ days, storeId, ownedBy });
  const owners = groupUsage(rows, withOwner).slice(0, 12).map((g) => ({ owner: g.label, ...(g.sub && { email: g.sub }), requests: g.sums.requests, tokens: g.sums.inputTokens + g.sums.outputTokens }));
  return { period: `the last ${days} days, today included`, ...summarizeUsage(rows), by_store_owner_account: owners, admin: "/admin/platform/ai/usage" };
}

async function getReferralProgram(_ctx: ManagerContext, { referrers, limit }: PlatformToolInput<"get_referral_program">) {
  const [settings, totals, list] = await Promise.all([getReferralSettings(), referralTotals(), referrers ? listReferrers() : Promise.resolve([])]);
  const sums = (rows: { currency: string; minor: number }[]) => rows.map((r) => money(r.minor, r.currency));
  return {
    on: settings.enabled,
    commission: percent(settings.commissionBps),
    months: settings.months,
    pending_days: settings.pendingDays,
    cookie_days: settings.cookieDays,
    referrers: totals.referrers,
    referred_stores: totals.referredStores,
    commission_earned: sums(totals.earned),
    credit_used_on_invoices: sums(totals.applied),
    credit_owed: sums(totals.outstanding),
    ...(referrers && {
      top_referrers: list
        .sort((a, b) => b.stores - a.stores || b.visits - a.visits)
        .slice(0, limit)
        .map((r) => ({ email: r.email, stores: r.stores, visits: r.visits, blocked: Boolean(r.blockedAt), credit: r.balances.map((b) => money(b.availableMinor, b.currency)) })),
    }),
    admin: "/admin/platform/referrals",
  };
}

async function setReferralProgram(ctx: ManagerContext, input: PlatformToolInput<"set_referral_program">) {
  const before = await getReferralSettings();
  const result = await saveReferralSettings(ctx.account, {
    enabled: input.enabled ?? before.enabled,
    commissionBps: input.percent === undefined ? before.commissionBps : Math.round(input.percent * 100),
    months: input.months ?? before.months,
    pendingDays: input.pending_days ?? before.pendingDays,
    cookieDays: input.cookie_days ?? before.cookieDays,
  });
  if (!result.ok) return fail(result.problems.join(" "));
  ctx.invalidate(REFERRALS_TAG);
  // Invoices and credit notes reach the program through Kaizen's billing webhook: make sure it sends them.
  if (input.enabled) await Promise.all(platformModes().map((mode) => ensureBillingEvents(mode)));
  const after = await getReferralSettings();
  await audit(ctx.account.id, null, "platform.assistant.set_referral_program", { input });
  return { done: `The referral program is ${after.enabled ? "on" : "off"}: ${percent(after.commissionBps)} for ${after.months} months, credit usable after ${after.pendingDays} days.` };
}

/** Kaizena Flow's own site for the website tools (D308 A2c): its pages, menus, header and footer, with no store. */
const ownSite = (ctx: ManagerContext) => ({ account: ctx.account, store: null, invalidate: ctx.invalidate });

const PLATFORM_HANDLERS: Record<PlatformToolName, Handler> = {
  list_pages: async (_ctx: ManagerContext, { type }: PlatformToolInput<"list_pages">) => {
    const [pages, locks] = await Promise.all([listPages(null, type), lockResults(null, type)]);
    return {
      pages: pages.map((p) => ({
        id: p.id,
        title: p.title,
        address: p.slug,
        state: p.state,
        published: p.publishedAt,
        // A locked page on the site (D988): its key and how many readers opened it over the last 30 days. Kaizena Flow sells no pages.
        ...(locks[p.id] && { lock: lockForTool(locks[p.id], () => "") }),
      })),
    };
  },
  get_page: (ctx: ManagerContext, input: PlatformToolInput<"get_page">) => getPageTool(ownSite(ctx), input),
  list_page_builds: (ctx: ManagerContext, input: PlatformToolInput<"list_page_builds">) => listPageBuildsTool(ownSite(ctx), input),
  build_page: (ctx: ManagerContext, input: PlatformToolInput<"build_page">) => buildPageTool(ownSite(ctx), input),
  cancel_page_build: (ctx: ManagerContext, input: PlatformToolInput<"cancel_page_build">) => cancelPageBuildTool(ownSite(ctx), input),
  edit_page: (ctx: ManagerContext, input: PlatformToolInput<"edit_page">) => editPageTool(ownSite(ctx), input),
  publish_page: (ctx: ManagerContext, input: PlatformToolInput<"publish_page">) => publishPageTool(ownSite(ctx), input),
  get_menus: (ctx: ManagerContext) => getMenusTool(ownSite(ctx)),
  set_header_footer: (ctx: ManagerContext, input: PlatformToolInput<"set_header_footer">) => setHeaderFooterTool(ownSite(ctx), input),
  draft_header_footer: (ctx: ManagerContext, input: PlatformToolInput<"draft_header_footer">) => draftHeaderFooterTool(ownSite(ctx), input),
  use_header_footer: (ctx: ManagerContext, input: PlatformToolInput<"use_header_footer">) => chooseHeaderFooterTool(ownSite(ctx), input),
  set_page_place: (ctx: ManagerContext, input: PlatformToolInput<"set_page_place">) => setPagePlaceTool(ownSite(ctx), input),
  save_menu: (ctx: ManagerContext, input: PlatformToolInput<"save_menu">) => saveMenuTool(ownSite(ctx), input),
  search_web: (ctx: ManagerContext, input: PlatformToolInput<"search_web">) => searchWebTool(ownSite(ctx), input),
  read_web_page: (ctx: ManagerContext, input: PlatformToolInput<"read_web_page">) => readWebPageTool(ownSite(ctx), input),
  save_research_note: (ctx: ManagerContext, input: PlatformToolInput<"save_research_note">) => saveResearchNoteTool(ownSite(ctx), input),
  list_research_notes: (ctx: ManagerContext, input: PlatformToolInput<"list_research_notes">) => listResearchNotesTool(ownSite(ctx), input),
  compare_options: (ctx: ManagerContext, input: PlatformToolInput<"compare_options">) => compareOptionsTool(ownSite(ctx), input),
  get_brand: (ctx: ManagerContext) => getBrandTool(ownSite(ctx)),
  set_brand: (ctx: ManagerContext, input: PlatformToolInput<"set_brand">) => setBrandTool(ownSite(ctx), input),
  make_brand_marks: (ctx: ManagerContext, input: PlatformToolInput<"make_brand_marks">) => makeBrandMarksTool(ownSite(ctx), input),
  // Kaizena Flow's own forms (D705 F5).
  list_forms: (ctx: ManagerContext, input: PlatformToolInput<"list_forms">) => listFormsTool(ownSite(ctx), input),
  make_form: (ctx: ManagerContext, input: PlatformToolInput<"make_form">) => makeFormTool(ownSite(ctx), input),
  change_form: (ctx: ManagerContext, input: PlatformToolInput<"change_form">) => changeFormTool(ownSite(ctx), input),
  place_form: (ctx: ManagerContext, input: PlatformToolInput<"place_form">) => placeFormTool(ownSite(ctx), input),
  form_responses: (ctx: ManagerContext, input: PlatformToolInput<"form_responses">) => formResponsesTool(ownSite(ctx), input),
  list_ab_tests: (_ctx: ManagerContext, input: PlatformToolInput<"list_ab_tests">) => listAbTests(input),
  explain_ab_test: (ctx: ManagerContext, input: PlatformToolInput<"explain_ab_test">) => explainAbTest(ctx.account, input),
  get_referral_program: getReferralProgram,
  set_referral_program: setReferralProgram,
  // The AI's price tuning (D854): facts counted in code, one price changed as far as Platform → Plans allows.
  platform_pricing_facts: (_ctx: ManagerContext, input: PlatformToolInput<"platform_pricing_facts">) => platformPricingFacts(input),
  set_platform_price: (ctx: ManagerContext, input: PlatformToolInput<"set_platform_price">) => setPlatformPriceTool(ctx, input),
  platform_overview: platformOverview,
  support_overview: platformSupportOverviewTool,
  list_access_requests: listRequests,
  approve_access_request: approveRequest,
  decline_access_request: declineRequest,
  list_stores: listStores,
  get_store: getStoreTool,
  list_plans: listPlansTool,
  list_owners: listOwners,
  get_owner: getOwner,
  plan_reminder_stats: planReminders,
  list_platform_emails: listPlatformEmails,
  platform_ai_usage: platformAiUsage,
  store_usage: storeUsageTool,
};

/** Runs a platform tool for a platform admin; gated ones only once approved. */
export async function runPlatformTool(ctx: ManagerContext, name: string, raw: unknown): Promise<unknown> {
  if (!ctx.account.platformAdmin) return fail("Only platform admins can do this.");
  const tool = PLATFORM_TOOLS_BY_NAME[name];
  if (!tool) return fail(`There is no tool called ${name}.`);
  const input = readToolInput(tool, raw);
  if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
  const result = await PLATFORM_HANDLERS[name as PlatformToolName](ctx, input.input as never);
  // Kaizena Flow's own site changed by the AI manager (D308): written down as a store's are, in the Website area.
  if (SITE_CHANGES.has(name)) await audit(ctx.account.id, null, `platform.assistant.${name}`, { args: input.input as Record<string, unknown> }, { area: "website" });
  return result;
}

const SITE_CHANGES = new Set(["make_form", "change_form", "place_form", "build_page", "edit_page", "publish_page", "set_page_place", "save_menu", "set_header_footer", "draft_header_footer", "use_header_footer"]);

/** Whether a platform tool's call needs the admin's yes: a site tool asks its own rule (a menu only while shown), the rest always. */
export async function platformGateNeeded(name: string, raw: unknown): Promise<boolean> {
  // A price changes without a yes only within the range the platform owner set (D854).
  if (name === "set_platform_price") return platformPriceGateNeeded(raw);
  return SITE_CHANGES.has(name) ? platformSiteGateNeeded(name, raw) : true;
}

/** Checks a gated platform call before it is kept for a yes, so the admin is never asked to approve what could not be done. */
export async function preflightPlatformTool(ctx: ManagerContext, name: string, raw: unknown): Promise<void> {
  if (!ctx.account.platformAdmin) return fail("Only platform admins can do this.");
  if (name === "set_platform_price") return preflightPlatformPrice(raw);
  if (!SITE_CHANGES.has(name)) return;
  const tool = PLATFORM_TOOLS_BY_NAME[name];
  const input = tool ? readToolInput(tool, raw) : null;
  if (!input?.ok) return fail(`The arguments could not be read: ${input?.problem ?? "unknown tool"}`);
  await preflightPlatformSiteTool(ownSite(ctx), name, input.input);
}
