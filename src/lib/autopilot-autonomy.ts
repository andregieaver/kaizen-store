import { z } from "zod";

import type { ChallengeState } from "./autopilot-challenge";
import { marginFloorProblem } from "./margin-floor";
import type { GateCategory } from "./owner-tools";

/**
 * How far the autopilot may go on its own (D309, `docs/ai-autopilot.md` 7.4): the owner's level per area and their budgets. Only calls that
 * wait for a yes in a person's own turn (gated calls) meet these rules; everything else runs as it does for the person. Pure: the one rule
 * `autonomyDecision()`, with the facts it needs (a price change's size, a discount's depth, the month's AI cost) read first.
 */

export const AUTONOMY_AREAS = ["catalogue", "website", "design", "setup", "marketing", "messages", "money"] as const;
export type AutonomyArea = (typeof AUTONOMY_AREAS)[number];

export const AUTONOMY_LEVELS = ["ask", "tell", "auto"] as const;
export type AutonomyLevel = (typeof AUTONOMY_LEVELS)[number];

/** The area of every gated call the autopilot may make without a yes, at the owner's level. */
export const TOOL_AREAS: Readonly<Record<string, AutonomyArea>> = {
  // Catalogue
  update_product: "catalogue",
  set_prices: "catalogue",
  set_product_status: "catalogue",
  update_category: "catalogue",
  archive_product: "catalogue",
  set_stock: "catalogue",
  set_backorder: "catalogue",
  // Goods that arrived (AGT-01): the stock the order says, as set_stock.
  receive_purchase_order: "catalogue",
  // A price list's fixed prices (AGT-01), as set_prices.
  set_price_list_prices: "catalogue",
  // What a price list reaches and its quantity breaks and rules (AGT-01), as its prices are.
  set_price_list_scope: "catalogue",
  set_price_list_breaks: "catalogue",
  set_price_list_rules: "catalogue",
  create_field_group: "catalogue",
  set_fields: "catalogue",
  // Website
  set_header_footer: "website",
  use_header_footer: "website",
  publish_page: "website",
  // A course put on the site or taken off (D1000), as a page.
  publish_course: "website",
  set_page_place: "website",
  save_menu: "website",
  unpublish_page: "website",
  // A live form's questions and settings (D705 F5), as a published page's.
  change_form: "website",
  add_redirect: "website",
  save_search_synonym: "website",
  save_search_rule: "website",
  delete_search_merchandising: "website",
  publish_entry: "website",
  unpublish_entry: "website",
  save_content_type: "website",
  start_experiment: "website",
  stop_experiment: "website",
  apply_winner: "website",
  // An article published at a set time (D341), as publish_page.
  schedule_article: "website",
  // A page, header, footer or theme changed at a set time (D340), as publish_page; a theme that costs money is refused before it is kept.
  schedule_site_change: "website",
  set_recommendations: "website",
  add_recommendation_rule: "website",
  remove_recommendation_rule: "website",
  // Design: a theme that costs money always waits (`costsMoney`)
  make_theme_live: "design",
  // Setup
  set_store_details: "setup",
  set_countries: "setup",
  set_languages: "setup",
  set_currencies: "setup",
  set_flat_shipping: "setup",
  // How prices show and who may request a quote (D437): settings of the shop, as its shipping is.
  set_price_display: "setup",
  set_quote_requests: "setup",
  // What the checkout asks (D357): a setting of the shop, as its shipping is.
  save_checkout_question: "setup",
  // A reminder to sign goes to a customer in the store's name.
  remind_contract_signer: "messages",
  save_shipping_method: "setup",
  // A member of staff's hours (AGT-01): when shoppers can book them.
  set_working_hours: "setup",
  connect_domain: "setup",
  // Marketing
  create_discount: "marketing",
  set_discount_active: "marketing",
  create_campaign: "marketing",
  set_campaign_active: "marketing",
  set_bonus_program: "marketing",
  set_affiliate_program: "marketing",
  switch_email_automation: "marketing",
  // An automation's words and days (D4), as switching it is.
  write_email_automation: "marketing",
  // A cart reminder written (D653), as an automation is.
  write_cart_reminder: "marketing",
  // A loyalty reward switched on or off (AGT-01), as a discount is.
  switch_loyalty_reward: "marketing",
  // A loyalty reward made or changed (AGT-01), as a discount is made.
  save_loyalty_reward: "marketing",
  // A social post put out to the store's followers (D870 S3.3): only while the owner's *Post on its own within my rules* is on and the post
  // passes them (`socialProblem`), whatever the marketing level; otherwise it waits for a yes.
  publish_social_post: "marketing",
  // Messages to customers and staff
  mark_order_sent: "messages",
  send_draft_order: "messages",
  // Declining a request for a quote emails the customer a reply (D437), as declining a return does.
  decline_quote: "messages",
  cancel_booking: "messages",
  approve_return: "messages",
  decline_return: "messages",
  email_customer: "messages",
  // An update about an order in the store's fixed words (D635), counted with the other emails to customers.
  tell_customer_about_order: "messages",
  // A verified customer's own address change, before anything is sent (D640): customer service, as an update to them is.
  carry_out_address_change: "messages",
  resend_order_email: "messages",
  issue_work_invoice: "messages",
  propose_exchange: "messages",
  reply_to_support: "messages",
  post_to_slack: "messages",
  // A report emailed to the store's own people on a schedule (AGT-01).
  schedule_report: "messages",
  // Money
  block_affiliate: "money",
  // An ad budget in the owner's own ad account (D585): a raise also meets the account's monthly limit and the largest raise (`adProblem`).
  set_ad_budget: "money",
  // A paused copy spends nothing (D694): switching it on is set_ad_budget's, under the owner's limit.
  copy_ad: "money",
  // Stock bought from a supplier (`docs/100-day-challenge.md` C3): also within the purchasing budget, per order and a month (`purchaseProblem`).
  create_purchase_order: "money",
  // A drop-ship supplier's order sent again or cancelled (C2): the parcel and the stock, as counting a delivery in is.
  answer_supplier_order: "catalogue",
};

/**
 * Always kept for a yes, whatever the level: who works in the store, domains and their DNS, refunds and other money out, the plan with
 * Kaizena Flow, features, opening the store, and the platform's access requests and referral program. Every gated tool is here or in
 * `TOOL_AREAS` (`autopilot-autonomy.test.ts`).
 */
export const NEVER_AUTOMATIC: ReadonlySet<string> = new Set([
  // A price rule rewrites every price of a country at once (D335): a person always says yes to it.
  "set_market_price_rule",
  // A producer registration decides what a country's shoppers can buy, and its number is the owner's to give (D342): never automatic.
  "save_producer_registration",
  // A visitor's comment is shown only once a person has read it (D341): never automatic.
  "moderate_blog_comment",
  // A course presented on video spends the store's month of presenter minutes (D1004): the owner always says yes.
  "present_course",
  "invite_staff",
  "change_staff_role",
  "remove_staff",
  "change_dns",
  "set_up_email",
  "verify_domain_for",
  "undo_dns_change",
  "switch_nameservers",
  "set_domain_renewal",
  "buy_domain",
  "renew_domain",
  // A broadcast reaches the whole list at once and cannot be called back: a person always reads it first.
  "send_broadcast",
  // A text message costs money for every number and cannot be called back (D4): a person always reads it first.
  "send_text_message",
  "refund_order",
  // Cancelling a paid order refunds it in the same step (C6): money back to a customer, so in the challenge it goes to the refund queue.
  "cancel_order",
  "change_order",
  "process_exchange",
  // Goods sent again for nothing (B3, D679): outside the challenge a person always says yes.
  "send_replacement",
  "adjust_customer_credits",
  // A customer's group decides the prices and terms they get (AGT-01): a person always says yes.
  "set_customer_group",
  // A creator is a person judged by a person, and what they are paid is money (AGT-01).
  "decide_creator",
  "set_creator_rate",
  "record_creator_payout",
  // Who a price list is for decides who pays what (AGT-01), as a customer's group does.
  "set_price_list_buyers",
  "issue_gift_card",
  "change_plan",
  "end_plan",
  "set_feature",
  "open_store",
  "approve_access_request",
  "decline_access_request",
  "set_referral_program",
  "contact_kaizen_support",
  // Kaizena Flow's own prices (D854): their own setting on Platform → Plans decides, never the autopilot's levels.
  "set_platform_price",
  // An extension's free trial (D852): only on the owner's own yes, never from a plan.
  "start_extension_trial",
  "start_autopilot_plan",
  "resume_autopilot_plan",
  // A purchase with the AI wallet (D599): every one waits for the owner's yes in this step (`docs/agent-spending.md` 5).
  "request_purchase",
]);

/** Emails to one customer the autopilot may send itself, at most `customerEmailsPerWeek` in seven days (counted from the audit log). */
export const CUSTOMER_EMAIL_TOOLS = ["email_customer", "reply_to_support", "tell_customer_about_order"] as const;

/** Gate categories that are never automatic, for a tool added later without an area. */
const NEVER_CATEGORIES: ReadonlySet<GateCategory> = new Set(["access", "domain", "plan"]);

/** Whether a plan a review made waits for the owner's yes or starts at once (D328). */
export const PLAN_STARTS = ["ask", "auto"] as const;
export type PlanStarts = (typeof PLAN_STARTS)[number];

export const autonomySettingsSchema = z.object({
  paused: z.boolean().default(false),
  levels: z.partialRecord(z.enum(AUTONOMY_AREAS), z.enum(AUTONOMY_LEVELS)).default({}),
  budgets: z
    .object({
      /** The autopilot's AI cost a calendar month (UTC), in US dollars, as D145 prices every call; null: no limit of its own. */
      aiMonthlyUsd: z.number().min(0).max(100_000).nullable().default(5),
      /** The deepest discount or campaign it may make without a yes, in percent. */
      discountPercent: z.number().int().min(0).max(100).default(20),
      /** The largest change of a variant's price it may make without a yes, in percent of the price now. */
      priceChangePercent: z.number().int().min(0).max(1000).default(10),
      /** Emails to customers (`CUSTOMER_EMAIL_TOOLS`) it may send without a yes in seven days; 0: every one asks. */
      customerEmailsPerWeek: z.number().int().min(0).max(100).default(5),
      /**
       * The largest raise of an ad budget it may make without a yes, in percent of the daily budget now (D585). What the ads may spend in a
       * month is the ad account's own limit (`ad_accounts.monthly_limit_minor`, on the Ads page), in its currency.
       */
      adRaisePercent: z.number().int().min(0).max(1000).default(20),
      /**
       * The lowest margin a price, discount or campaign it makes itself may leave any product, in percent of the price without VAT
       * (`src/lib/margin-floor.ts`, `docs/100-day-challenge.md` D5); null: no floor of its own.
       */
      marginFloorPercent: z.number().min(0).max(95).nullable().default(null),
      /**
       * The stock it may buy itself (`docs/100-day-challenge.md` C3), in the store's main currency: the most one purchase order may cost and what
       * the month's purchase orders may add up to (`src/lib/purchase-budget.ts`); both null: every purchase order waits for a yes.
       */
      purchasePerOrder: z.number().min(0).max(100_000_000).nullable().default(null),
      purchaseMonthly: z.number().min(0).max(1_000_000_000).nullable().default(null),
    })
    .default({
      aiMonthlyUsd: 5,
      discountPercent: 20,
      priceChangePercent: 10,
      customerEmailsPerWeek: 5,
      adRaisePercent: 20,
      marginFloorPercent: null,
      purchasePerOrder: null,
      purchaseMonthly: null,
    }),
  /** Whether and how it keeps working toward the goals once a plan ends (D328, `docs/ai-autopilot.md` 12.1). */
  planning: z
    .object({
      /** *Keep working toward my goals*: off, no goal is reviewed and stores behave as before. */
      continues: z.boolean().default(false),
      /** A review's plan waits for the owner's yes (`ask`) or starts at once (`auto`). */
      starts: z.enum(PLAN_STARTS).default("ask"),
      /** Days after its last review a goal is looked at again when nothing else brought it up. */
      reviewDays: z.number().int().min(1).max(30).default(7),
      /** Plans a review may start itself in seven days; past it a plan waits for a yes. */
      plansPerWeek: z.number().int().min(1).max(20).default(3),
      /** *React to what happens* (D331, `docs/ai-autopilot.md` 15.2): off, no event is found or answered. */
      reacts: z.boolean().default(false),
      /** Minutes a customer waits for a person before the autopilot looks (D331). */
      waitMinutes: z.number().int().min(5).max(240).default(15),
      /**
       * *Test my page changes first when there is enough traffic* (ecosystem plan E4.1, D729, `src/lib/autopilot-tests.ts`): a change it would
       * publish itself to a live page becomes an A/B test where the page's visitors would answer one within three weeks. On unless switched off.
       */
      testsPageChanges: z.boolean().default(true),
    })
    .default({ continues: false, starts: "ask", reviewDays: 7, plansPerWeek: 3, reacts: false, waitMinutes: 15, testsPageChanges: true }),
  /**
   * Challenge mode while it is on (`src/lib/autopilot-challenge.ts`): set by the server from `autopilot_settings.challenge` (`withChallenge()`),
   * never saved from here, so an owner's form cannot switch it.
   */
  challenge: z.custom<ChallengeState>((v) => v === null || (typeof v === "object" && v !== null && (v as { active?: unknown }).active === true)).nullable().default(null),
});
export type AutonomySettings = z.output<typeof autonomySettingsSchema>;

export const DEFAULT_AUTONOMY: AutonomySettings = autonomySettingsSchema.parse({});

/** Settings as stored, read safely: anything unreadable falls back to the defaults (ask for everything). */
export function readAutonomy(raw: unknown): AutonomySettings {
  const parsed = autonomySettingsSchema.safeParse(raw ?? {});
  // Challenge mode is never read from what was given: only the server's `withChallenge()` sets it.
  return parsed.success ? { ...parsed.data, challenge: null } : DEFAULT_AUTONOMY;
}

export const levelOf = (settings: AutonomySettings, area: AutonomyArea): AutonomyLevel => settings.levels[area] ?? "ask";

/**
 * What the code read for a call before deciding: a price change's size, a discount's depth (percent), whether a theme costs money, and the
 * emails to customers it sent itself in the last seven days.
 */
export type AutonomyFacts = {
  priceChangePercent?: number | null;
  discountPercent?: number | null;
  costsMoney?: boolean | null;
  customerEmailsThisWeek?: number | null;
  /** An ad budget's change (D585): why it must ask by the owner's ad limit and largest raise (`adChangeProblem()`), or null when it may. */
  adProblem?: string | null;
  /** The lowest margin any product would have after the call (`lowestMargin()`), null when it cannot be measured. */
  lowestMarginPercent?: number | null;
  /** The call takes nothing off a product's price (free shipping): the floor does not apply. */
  marginUntouched?: boolean;
  /** Broadcasts it sent itself in the last seven days (challenge mode). */
  broadcastsThisWeek?: number | null;
  /** Answers to customers on the support desk it sent itself in the last 24 hours (challenge mode). */
  supportRepliesToday?: number | null;
  /** What processing a confirmed exchange gives back to the customer, in minor units (B3, D675); null when it could not be read. */
  exchangeRefundMinor?: number | null;
  /** A purchase order against the purchasing budget (`purchaseBudgetProblem()`): why it must ask, or null when it may. */
  purchaseProblem?: string | null;
  /** A lost parcel's replacement against the challenge's cap (`replacementCapProblem()`, B3, D679): why it must ask, or null when it may. */
  replacementProblem?: string | null;
  /**
   * The money a change to a paid order moves as the order editor previews it (A2, D804): `none`, `refund` (money back to the customer) or
   * `charge` (a link to pay more); null when the change could not be previewed or would be refused.
   */
  orderChangeMoney?: "none" | "refund" | "charge" | null;
  /**
   * A social post against the owner's *Post on its own within my rules* (D870 S3.3, `socialRulesAutopilotProblem()`): why it must ask (the
   * switch off, the quiet hours, the post's check or product), or null when it may.
   */
  socialProblem?: string | null;
};

/**
 * Calls that otherwise always ask but run in challenge mode within its own budgets (`docs/100-day-challenge.md` 4A2): a broadcast within the
 * broadcasts a week. Refunds and every other money back to a customer stay the person's (the rule allows exactly that). Also by their own
 * facts in `autonomyDecision()`: an exchange and a change to an order that give nothing back, a lost parcel's replacement, and a country's
 * price rule within the largest price change and the margin floor (A2, D804).
 */
export const CHALLENGE_AUTOMATIC: Readonly<Record<string, AutonomyArea>> = { send_broadcast: "marketing" };

export type AutonomyDecision = { run: true; tell: boolean; area: AutonomyArea } | { run: false; why: string };

/**
 * Whether the autopilot may make a gated call itself (`run`, telling the owner afterwards when their level is *Do it and tell me*) or must
 * keep it for their yes, with the reason in words.
 */
export function autonomyDecision(settings: AutonomySettings, tool: string, gate: GateCategory, facts: AutonomyFacts = {}): AutonomyDecision {
  const challenge = settings.challenge;
  if (challenge && tool === "send_broadcast") {
    if (facts.broadcastsThisWeek === undefined || facts.broadcastsThisWeek === null) return { run: false, why: "The broadcasts it sent this week could not be counted." };
    if (facts.broadcastsThisWeek >= challenge.broadcastsPerWeek) {
      return { run: false, why: `It has sent ${facts.broadcastsThisWeek} broadcasts itself in seven days, the challenge's limit is ${challenge.broadcastsPerWeek}.` };
    }
    return { run: true, tell: levelOf(settings, CHALLENGE_AUTOMATIC.send_broadcast) === "tell", area: CHALLENGE_AUTOMATIC.send_broadcast };
  }
  // In challenge mode an exchange's goods move by themselves (`docs/100-day-challenge.md` 4A2, B3, D675): a confirmed exchange that gives nothing
  // back to the customer (even, or the customer pays the difference by link) is processed; one that refunds is money back and waits.
  if (challenge && tool === "process_exchange") {
    if (facts.exchangeRefundMinor === undefined || facts.exchangeRefundMinor === null) return { run: false, why: "The exchange's refund could not be read." };
    if (facts.exchangeRefundMinor > 0) return { run: false, why: "The exchange gives money back to the customer, which waits for you." };
    return { run: true, tell: levelOf(settings, "messages") === "tell", area: "messages" };
  }
  // In challenge mode a change to a paid order that moves no money runs by itself (A2, D804): a refund waits in the refund queue, and a
  // higher total, a link the customer is asked to pay, waits too.
  if (challenge && tool === "change_order") {
    const money = facts.orderChangeMoney;
    if (money === undefined || money === null) return { run: false, why: "The change could not be previewed." };
    if (money === "refund") return { run: false, why: "The change gives money back to the customer, which waits for you." };
    if (money === "charge") return { run: false, why: "The change asks the customer to pay more, which waits for you." };
    return { run: true, tell: levelOf(settings, "messages") === "tell", area: "messages" };
  }
  // In challenge mode a country's price rule runs by itself within the largest price change and the margin floor (A2, D5, D804), at the
  // catalogue's level, as a price change does.
  if (challenge && tool === "set_market_price_rule") {
    const level = levelOf(settings, "catalogue");
    if (level === "ask") return { run: false, why: `Your autonomy setting for ${AREA_WORDS.catalogue.toLowerCase()} is Ask me first.` };
    if (facts.priceChangePercent === undefined || facts.priceChangePercent === null) return { run: false, why: "The price changes could not be measured." };
    if (facts.priceChangePercent > settings.budgets.priceChangePercent) {
      return { run: false, why: `It changes a price by ${round(facts.priceChangePercent)} %, more than your limit of ${settings.budgets.priceChangePercent} %.` };
    }
    const problem = facts.marginUntouched ? null : marginFloorProblem(facts.lowestMarginPercent, settings.budgets.marginFloorPercent);
    if (problem) return { run: false, why: problem };
    return { run: true, tell: level === "tell", area: "catalogue" };
  }
  // In challenge mode a lost or returned parcel's goods are sent again by themselves within the cap on their value (B3, D679); outside it, never.
  if (challenge && tool === "send_replacement") {
    if (facts.replacementProblem === undefined) return { run: false, why: "The replacement's value could not be read." };
    if (facts.replacementProblem !== null) return { run: false, why: facts.replacementProblem };
    return { run: true, tell: levelOf(settings, "money") === "tell", area: "money" };
  }
  if (NEVER_AUTOMATIC.has(tool) || NEVER_CATEGORIES.has(gate)) return { run: false, why: "This always waits for your yes." };
  // The owner's own switch for social posts decides (D870 S3.3), not the marketing level: it was switched on for exactly this.
  if (tool === "publish_social_post") {
    if (facts.socialProblem === undefined) return { run: false, why: "The post could not be read against your rules for posting." };
    if (facts.socialProblem !== null) return { run: false, why: facts.socialProblem };
    return { run: true, tell: true, area: "marketing" };
  }
  const area = TOOL_AREAS[tool];
  if (!area) return { run: false, why: "This always waits for your yes." };
  const level = levelOf(settings, area);
  if (level === "ask") return { run: false, why: `Your autonomy setting for ${AREA_WORDS[area].toLowerCase()} is Ask me first.` };
  if (tool === "set_prices") {
    if (facts.priceChangePercent === undefined || facts.priceChangePercent === null) return { run: false, why: "The price change could not be measured." };
    if (facts.priceChangePercent > settings.budgets.priceChangePercent) {
      return { run: false, why: `It changes a price by ${round(facts.priceChangePercent)} %, more than your limit of ${settings.budgets.priceChangePercent} %.` };
    }
  }
  // A premium theme the store does not have is money out: never without a yes, whatever the level (D308).
  if (tool === "make_theme_live") {
    if (facts.costsMoney === undefined || facts.costsMoney === null) return { run: false, why: "What the theme costs could not be read." };
    if (facts.costsMoney) return { run: false, why: "This theme costs money, which always waits for your yes." };
  }
  if (tool === "set_ad_budget") {
    if (facts.adProblem === undefined) return { run: false, why: "The ad account could not be read." };
    if (facts.adProblem !== null) return { run: false, why: facts.adProblem };
  }
  if (tool === "create_purchase_order") {
    if (facts.purchaseProblem === undefined) return { run: false, why: "The purchase order could not be measured against the purchasing budget." };
    if (facts.purchaseProblem !== null) return { run: false, why: facts.purchaseProblem };
  }
  // In challenge mode an answer on the support desk has a daily budget of its own: answering customers is the work, not marketing.
  if (challenge && tool === "reply_to_support") {
    if (facts.supportRepliesToday === undefined || facts.supportRepliesToday === null) return { run: false, why: "The answers it sent today could not be counted." };
    if (facts.supportRepliesToday >= challenge.supportRepliesPerDay) {
      return { run: false, why: `It has answered ${facts.supportRepliesToday} customers itself in 24 hours, the challenge's limit is ${challenge.supportRepliesPerDay}.` };
    }
    return { run: true, tell: level === "tell", area };
  }
  if ((CUSTOMER_EMAIL_TOOLS as readonly string[]).includes(tool)) {
    if (facts.customerEmailsThisWeek === undefined || facts.customerEmailsThisWeek === null) return { run: false, why: "The emails it sent this week could not be counted." };
    if (facts.customerEmailsThisWeek >= settings.budgets.customerEmailsPerWeek) {
      return { run: false, why: `It has sent ${facts.customerEmailsThisWeek} emails to customers itself in seven days, your limit is ${settings.budgets.customerEmailsPerWeek}.` };
    }
  }
  if (tool === "create_discount" || tool === "create_campaign") {
    if (facts.discountPercent === undefined || facts.discountPercent === null) return { run: false, why: "How deep the offer goes could not be measured." };
    if (facts.discountPercent > settings.budgets.discountPercent) {
      return { run: false, why: `It takes ${round(facts.discountPercent)} % off, more than your limit of ${settings.budgets.discountPercent} %.` };
    }
  }
  if (MARGIN_TOOLS.has(tool) && !facts.marginUntouched) {
    const problem = marginFloorProblem(facts.lowestMarginPercent, settings.budgets.marginFloorPercent);
    if (problem) return { run: false, why: problem };
  }
  return { run: true, tell: level === "tell", area };
}

/** The calls the margin floor holds: what changes what a product sells for. */
export const MARGIN_TOOLS: ReadonlySet<string> = new Set(["set_prices", "create_discount", "create_campaign", "set_market_price_rule"]);

const round = (n: number) => Math.round(n * 10) / 10;

/** How deep a discount or campaign goes, in percent of the price, from its arguments; null when it cannot be said. */
export function discountDepth(tool: string, args: Record<string, unknown>): number | null {
  if (tool === "create_discount") return args.kind === "free_shipping" ? 0 : typeof args.percent === "number" ? args.percent : 10;
  if (tool === "create_campaign") {
    if (args.kind === "percent") return typeof args.percent === "number" ? args.percent : null;
    if (args.kind === "multi_buy" && typeof args.buy_quantity === "number" && typeof args.pay_quantity === "number" && args.buy_quantity > 0) {
      return ((args.buy_quantity - args.pay_quantity) / args.buy_quantity) * 100;
    }
    // A free product over an amount: its worth against the basket is not known here, so it always asks.
    return null;
  }
  return null;
}

/**
 * The largest change of any price, in percent of the price now: each country's new price against the variant's current one (both read
 * with the currency's own minor units). A price taken away counts as 100 %, a new price where none was as no change.
 */
export function largestPriceChange(
  current: readonly { sku: string; prices: Readonly<Record<string, string>> }[],
  changes: readonly { sku: string; prices: Readonly<Record<string, string>> }[],
  currencyOf: (market: string) => string | null,
  parsePrice: (text: string, currency: string) => number | null,
): number | null {
  let largest = 0;
  for (const change of changes) {
    const before = current.find((v) => v.sku.toLowerCase() === change.sku.toLowerCase());
    if (!before) return null;
    for (const [market, text] of Object.entries(change.prices)) {
      const currency = currencyOf(market);
      if (!currency) return null;
      const old = before.prices[market] ? parsePrice(before.prices[market], currency) : null;
      if (text.trim() === "") {
        if (old !== null) largest = Math.max(largest, 100);
        continue;
      }
      const next = parsePrice(text, currency);
      if (next === null) return null;
      if (old === null || old === 0) continue;
      largest = Math.max(largest, (Math.abs(next - old) / old) * 100);
    }
  }
  return largest;
}

export const AREA_WORDS: Record<AutonomyArea, string> = {
  catalogue: "Products",
  website: "Website",
  design: "Design",
  setup: "Store setup",
  marketing: "Marketing",
  messages: "Messages to customers",
  money: "Money",
};

/** The share of the autopilot's monthly AI budget at which its owners are told it is close (PSI AST-07). */
export const BUDGET_NEAR_SHARE = 0.8;

/** Where the month's AI spend stands against a budget in US dollars (null: none, so never near). Pure. */
export function budgetLevel(micros: number, budgetUsd: number | null): "ok" | "near" | "reached" {
  if (budgetUsd === null || budgetUsd <= 0) return budgetUsd === 0 && micros > 0 ? "reached" : "ok";
  const budget = budgetUsd * 1_000_000;
  if (micros >= budget) return "reached";
  return micros >= budget * BUDGET_NEAR_SHARE ? "near" : "ok";
}
