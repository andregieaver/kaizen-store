import "server-only";

import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import {
  answersByField,
  type AnswerInput,
  applyCheckoutRules,
  fieldAsked,
  FIELDS_MAX,
  movedTo,
  NO_RULES,
  RULES_MAX,
  type CheckoutFacts,
  type ChecklistOption,
  type CheckoutField,
  type CheckoutFieldKind,
  type FieldWidth,
  type CheckoutRule,
  type KnownIds,
  type RuleCondition,
  type RuleOutcome,
  type ShownField,
  type Words,
  shownField,
  CHECKOUT_FIELD_KINDS,
  hasBounds,
  hasOptions,
  todayInZone,
  type FieldBounds,
} from "@/lib/checkout-rules";
import { storeZoneOf } from "@/lib/dates";
import { boundsProblems, checklistProblems, fieldInputSchema, ruleInputSchema } from "@/lib/checkout-rules-schema";
import { shown, type Market } from "@/lib/markets";
import { SWITCHABLE_METHODS } from "@/lib/payment-methods";
import { DEFAULT_WEIGHT_GRAMS } from "@/lib/shipping-limits";

import { audit, type Membership } from "./auth";
import { refreshBuyFacts } from "./buy-facts";
import { termsOfProducts } from "./campaigns";
import { customerTierIds } from "./customer-tiers";
import { log } from "./log";
import { perRequest } from "./request-memo";
import { col, typedRow, typedRows } from "./typed-rows";

type Runner = Pick<ReturnType<typeof db>, "execute">;

/**
 * Checkout rules and fields (wave 9 unit D, D357, `docs/wave-9-platform.md` section 3, D): the only writer of `commerce.checkout_rules`,
 * `checkout_rule_skips` and `checkout_fields`, and the one place a basket's facts are read for the rules (`checkoutRuleOutcome()`), so the cart
 * (`cartSummary()`), the delivery reader (`resolveDelivery()`) and checkout (`placeOrder()`) evaluate the same rules on the same facts.
 */

const ruleRow = z.object({ id: col.uuid, name: col.text, position: col.int, conditions: z.unknown(), effect: z.unknown(), enabled: col.bool });

export type RuleRow = CheckoutRule & { position: number; enabled: boolean; skips: { reason: string; count: number; lastAt: string }[] };

/** The store's rules in order, with the skips each has gathered. */
export async function listCheckoutRules(storeId: string): Promise<RuleRow[]> {
  const rows = await typedRows(
    ruleRow,
    sql`select id, name, position, conditions, effect, enabled from commerce.checkout_rules where store_id = ${storeId}::uuid order by position, created_at`,
  );
  const skips = await db().execute(sql`
    select rule_id, reason, count, last_at from commerce.checkout_rule_skips where store_id = ${storeId}::uuid
  `);
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    position: r.position,
    enabled: r.enabled,
    conditions: r.conditions as CheckoutRule["conditions"],
    effect: r.effect as CheckoutRule["effect"],
    skips: skips
      .filter((s) => String(s.rule_id) === r.id)
      .map((s) => ({ reason: String(s.reason), count: Number(s.count), lastAt: new Date(String(s.last_at)).toISOString() })),
  }));
}

export type SaveRuleOutcome = { ok: true; id: string } | { ok: false; problems: string[] };

/** What the store's own ids say of a rule: a product, category, tag, group, delivery option or payment method not the store's is refused. */
/** Conditions that name a product, category, tag or group not the store's: a rule's or a question's (task 4). */
function conditionProblems(known: KnownIds, conditions: readonly RuleCondition[]): string[] {
  const problems: string[] = [];
  for (const c of conditions) {
    if (c.kind === "product" && c.ids.some((id) => !known.products.has(id))) problems.push("Choose products of this store.");
    if ((c.kind === "category" || c.kind === "tag") && c.ids.some((id) => !known.terms.has(id))) problems.push("Choose categories and tags of this store.");
    if (c.kind === "group" && c.ids.some((id) => !known.tiers.has(id))) problems.push("Choose customer groups of this store.");
  }
  return problems;
}

/**
 * The store's ids, with the products the conditions name among them: `knownIds()` leaves products out (a store may have many, and a basket
 * checks only those its rules name), so saving reads the named ones; without this every product a rule or question named was refused.
 */
async function knownForSaving(storeId: string, conditions: readonly RuleCondition[]): Promise<KnownIds> {
  const known = await knownIds(db(), storeId);
  const named = [...new Set(conditions.flatMap((c) => (c.kind === "product" ? c.ids : [])))];
  return { ...known, products: await productsKnown(db(), storeId, named) };
}

async function ruleProblems(storeId: string, rule: Omit<CheckoutRule, "id">, currencies: readonly string[]): Promise<string[]> {
  const known = await knownForSaving(storeId, rule.conditions);
  const problems: string[] = conditionProblems(known, rule.conditions);
  const e = rule.effect;
  if ((e.kind === "hide_shipping" || e.kind === "order_delivery" || e.kind === "delivery_price") && e.options.some((o) => !known.options.has(o))) problems.push("Choose delivery options of this store.");
  // A delivery priced by an amount is priced in the currencies the store shows (D402); another would never apply.
  if (e.kind === "delivery_price" && e.price.kind === "amount" && Object.keys(e.price.amounts).some((c) => !currencies.includes(c))) {
    problems.push("Give amounts in the store's own currencies.");
  }
  if (e.kind === "rename_shipping" && !known.options.has(e.option)) problems.push("Choose a delivery option of this store.");
  if (e.kind === "hide_payment_method" && e.methods.some((m) => !known.methods.has(m))) problems.push("Cards are always offered; choose other methods.");
  return [...new Set(problems)];
}

/** Makes or changes a rule. A new rule is saved off and goes last; a change keeps whether it is on. */
export async function saveCheckoutRule(member: Membership, id: string | null, raw: unknown): Promise<SaveRuleOutcome> {
  const parsed = ruleInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, problems: [...new Set(parsed.error.issues.map((i) => i.message))] };
  const input = parsed.data;
  const problems = await ruleProblems(member.store.id, input, member.store.localization.currencies.map((c) => c.currency));
  if (problems.length > 0) return { ok: false, problems };
  const storeId = member.store.id;
  if (id) {
    const done = await db().execute(sql`
      update commerce.checkout_rules set name = ${input.name}, conditions = ${JSON.stringify(input.conditions)}::jsonb, effect = ${JSON.stringify(input.effect)}::jsonb,
        updated_by = ${member.account.id}::uuid, updated_at = now()
      where store_id = ${storeId}::uuid and id = ${id}::uuid returning id
    `);
    if (done.length === 0) return { ok: false, problems: ["This rule is gone."] };
    // A rule put right starts again without its skips.
    await db().execute(sql`delete from commerce.checkout_rule_skips where store_id = ${storeId}::uuid and rule_id = ${id}::uuid`);
    await audit(member.account.id, storeId, "shipping.checkout_rule_changed", { effect: input.effect.kind, conditions: input.conditions.length }, { target: { type: "checkout_rule", id } });
    return { ok: true, id };
  }
  const [count] = await db().execute(sql`select count(*)::int as n from commerce.checkout_rules where store_id = ${storeId}::uuid`);
  if (Number(count?.n ?? 0) >= RULES_MAX) return { ok: false, problems: [`A store has at most ${RULES_MAX} checkout rules.`] };
  const [row] = await db().execute(sql`
    insert into commerce.checkout_rules (store_id, name, position, conditions, effect, created_by, updated_by)
    values (${storeId}::uuid, ${input.name},
      (select coalesce(max(position), -1) + 1 from commerce.checkout_rules where store_id = ${storeId}::uuid),
      ${JSON.stringify(input.conditions)}::jsonb, ${JSON.stringify(input.effect)}::jsonb, ${member.account.id}::uuid, ${member.account.id}::uuid)
    returning id
  `);
  const made = String(row.id);
  await audit(member.account.id, storeId, "shipping.checkout_rule_made", { effect: input.effect.kind, conditions: input.conditions.length }, { target: { type: "checkout_rule", id: made } });
  return { ok: true, id: made };
}

/** Switches a rule on or off. */
export async function switchCheckoutRule(member: Membership, id: string, on: boolean): Promise<boolean> {
  const done = await db().execute(sql`
    update commerce.checkout_rules set enabled = ${on}, updated_by = ${member.account.id}::uuid, updated_at = now()
    where store_id = ${member.store.id}::uuid and id = ${id}::uuid returning id
  `);
  if (done.length === 0) return false;
  await audit(member.account.id, member.store.id, on ? "shipping.checkout_rule_on" : "shipping.checkout_rule_off", {}, { target: { type: "checkout_rule", id } });
  return true;
}

/** Moves a rule one place up or down: the order rules are read in, which decides the first rename and the first refusal. */
export async function moveCheckoutRule(member: Membership, id: string, by: -1 | 1): Promise<void> {
  const rules = await listCheckoutRules(member.store.id);
  const at = rules.findIndex((r) => r.id === id);
  const to = at + by;
  if (at < 0 || to < 0 || to >= rules.length) return;
  const order = rules.map((r) => r.id);
  [order[at], order[to]] = [order[to], order[at]];
  await db().transaction(async (tx) => {
    for (const [i, ruleId] of order.entries()) {
      await tx.execute(sql`update commerce.checkout_rules set position = ${i} where store_id = ${member.store.id}::uuid and id = ${ruleId}::uuid`);
    }
  });
}

export async function deleteCheckoutRule(member: Membership, id: string): Promise<void> {
  const done = await db().execute(sql`delete from commerce.checkout_rules where store_id = ${member.store.id}::uuid and id = ${id}::uuid returning id`);
  if (done.length > 0) await audit(member.account.id, member.store.id, "shipping.checkout_rule_deleted", {}, { target: { type: "checkout_rule", id } });
}

/** Everything a rule may name that the store has: its delivery options in every country, products, categories and tags, groups, payment methods. */
export async function knownIds(runner: Runner, storeId: string): Promise<KnownIds> {
  const [row] = await runner.execute(sql`
    select
      (select coalesce(array_agg('method:' || id::text), '{}') from commerce.shipping_methods where store_id = ${storeId}::uuid) as methods,
      (select coalesce(array_agg('pickup:' || id::text), '{}') from commerce.pickup_options where store_id = ${storeId}::uuid) as pickups,
      (select coalesce(array_agg('local:' || id::text), '{}') from commerce.local_delivery_areas where store_id = ${storeId}::uuid) as areas,
      (select coalesce(array_agg(id::text), '{}') from commerce.terms where store_id = ${storeId}::uuid and content_type = 'product') as terms,
      (select coalesce(array_agg(id::text), '{}') from commerce.customer_tiers where store_id = ${storeId}::uuid) as tiers
  `);
  const list = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
  return {
    options: new Set(["flat", ...list(row?.methods), ...list(row?.pickups), ...list(row?.areas)]),
    // Products are checked one rule at a time against the basket's (`productsKnown()`): a store may have many.
    products: new Set(),
    terms: new Set(list(row?.terms)),
    tiers: new Set(list(row?.tiers)),
    methods: new Set(SWITCHABLE_METHODS.map((m) => m.type)),
  };
}

/** Which of the products the rules name still exist in the store. */
async function productsKnown(runner: Runner, storeId: string, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await runner.execute(sql`
    select id from commerce.products where store_id = ${storeId}::uuid and id in (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)})
  `);
  return new Set(rows.map((r) => String(r.id)));
}

/** The store's rules that are on, in order. */
async function activeRules(runner: Runner, storeId: string): Promise<CheckoutRule[]> {
  const rows = await runner.execute(sql`
    select id, name, conditions, effect from commerce.checkout_rules where store_id = ${storeId}::uuid and enabled order by position, created_at
  `);
  return rows.map((r) => ({ id: String(r.id), name: String(r.name), conditions: r.conditions as CheckoutRule["conditions"], effect: r.effect as CheckoutRule["effect"] }));
}

/**
 * The rules' outcome for a cart (D357): the basket's facts read from the cart's lines (products, their categories and tags, the weight of what is
 * shipped, the value shown) and the buyer's groups, evaluated by `applyCheckoutRules()`. `basketValueMinor` is the value the caller judges free
 * shipping on (as `resolveDelivery()` takes it); left out, the lines at their current prices. Skips are recorded, never thrown; a store with no
 * rule on reads nothing more.
 */
export async function checkoutRuleOutcome(
  runner: Runner,
  storeId: string,
  cartId: string,
  market: Pick<Market, "code" | "conversion">,
  { customerId = null, basketValueMinor }: { customerId?: string | null; basketValueMinor?: number } = {},
): Promise<RuleOutcome> {
  const rules = await activeRules(runner, storeId);
  if (rules.length === 0) return NO_RULES;
  const read = await cartFacts(runner, storeId, cartId, market, { customerId, basketValueMinor });
  if (!read) return NO_RULES;
  const { facts, locale } = read;
  const known = await knownIds(runner, storeId);
  const named = [...new Set(rules.flatMap((r) => (Array.isArray(r.conditions) ? r.conditions : []).flatMap((c) => (c?.kind === "product" && Array.isArray(c.ids) ? c.ids : []))))];
  const outcome = applyCheckoutRules(rules, facts, { ...known, products: await productsKnown(runner, storeId, named) }, locale);
  if (outcome.skipped.length > 0) await recordSkips(storeId, outcome.skipped);
  return outcome;
}

/**
 * What a cart's basket is, as checkout rules and questions with conditions read it (D357, task 4): its country, the currency it is shown
 * in and its value there, its weight, products, their categories and tags, and the buyer's groups; and its language. Null without the cart.
 */
export async function cartFacts(
  runner: Runner,
  storeId: string,
  cartId: string,
  market: Pick<Market, "code" | "conversion">,
  { customerId = null, basketValueMinor }: { customerId?: string | null; basketValueMinor?: number } = {},
): Promise<{ facts: CheckoutFacts; locale: string } | null> {
  // The currency and language the cart is shown in (a market's view, D109): what an amount is compared in and the words chosen.
  const [cart] = await runner.execute(sql`select currency, locale from commerce.carts where store_id = ${storeId}::uuid and id = ${cartId}::uuid`);
  if (!cart) return null;
  const lines = await runner.execute(sql`
    select p.id as product_id, cl.quantity, cl.starts_at, v.delivery, v.weight_grams, cp.amount_minor, p.kind
    from commerce.cart_lines cl
    join commerce.product_variants v on v.store_id = cl.store_id and v.id = cl.variant_id
    join commerce.products p on p.store_id = v.store_id and p.id = v.product_id
    left join commerce.current_prices cp on cp.variant_id = v.id and cp.market_code = ${market.code}
    where cl.store_id = ${storeId}::uuid and cl.cart_id = ${cartId}::uuid
  `);
  const [settings] = await runner.execute(sql`select default_weight_grams from commerce.shipping_settings where store_id = ${storeId}::uuid`);
  const defaultWeight = Number(settings?.default_weight_grams ?? DEFAULT_WEIGHT_GRAMS);
  const productIds = [...new Set(lines.map((l) => String(l.product_id)))];
  const terms = await termsOfProducts(runner, storeId, productIds);
  const weight = lines
    .filter((l) => l.delivery === "physical" && !l.starts_at)
    .reduce((sum, l) => sum + (l.weight_grams === null || l.weight_grams === undefined ? defaultWeight : Number(l.weight_grams)) * Number(l.quantity), 0);
  const value =
    basketValueMinor ??
    lines.reduce((sum, l) => {
      if (l.amount_minor === null || l.amount_minor === undefined || l.kind === "gift_card") return sum;
      const unit = shown(market, Number(l.amount_minor));
      return sum + (l.starts_at && (l.kind === "stay" || l.kind === "rental") ? unit : unit * Number(l.quantity));
    }, 0);
  const facts: CheckoutFacts = {
    country: market.code,
    currency: String(cart.currency).trim(),
    totalMinor: value,
    weightGrams: weight,
    productIds,
    termIds: [...new Set([...terms.values()].flat())],
    tierIds: await customerTierIds(runner, storeId, customerId),
  };
  return { facts, locale: String(cart.locale) };
}

/**
 * The questions a cart is asked (task 4): those switched on, less those whose conditions do not hold for its basket. The basket is read only
 * when a question has conditions. The cart page, the answers kept from it and `placeOrder()` all ask this, so a question not asked is never
 * required, and one a changed basket now asks stops the order until it is answered.
 */
export async function askedFields(
  runner: Runner,
  storeId: string,
  cartId: string | null,
  market: Pick<Market, "code" | "conversion">,
  options: { customerId?: string | null; basketValueMinor?: number } = {},
): Promise<FieldRow[]> {
  return askedOf(await listCheckoutFields(runner, storeId, { onlyOn: true }), runner, storeId, cartId, market, options);
}

async function askedOf(
  fields: FieldRow[],
  runner: Runner,
  storeId: string,
  cartId: string | null,
  market: Pick<Market, "code" | "conversion">,
  options: { customerId?: string | null; basketValueMinor?: number },
): Promise<FieldRow[]> {
  if (!fields.some((f) => (f.conditions ?? []).length > 0)) return fields;
  const read = cartId ? await cartFacts(runner, storeId, cartId, market, options) : null;
  return fields.filter((f) => fieldAsked(f, read?.facts ?? null));
}

/** Counts each skipped rule once per call, on its own connection so a refused order's rollback keeps it; never throws. */
async function recordSkips(storeId: string, skipped: RuleOutcome["skipped"]): Promise<void> {
  for (const s of skipped) {
    if (!/^[0-9a-f-]{36}$/i.test(s.ruleId)) continue;
    try {
      await db().execute(sql`
        insert into commerce.checkout_rule_skips (store_id, rule_id, reason) values (${storeId}::uuid, ${s.ruleId}::uuid, ${s.reason})
        on conflict (rule_id, reason) do update set count = commerce.checkout_rule_skips.count + 1, last_at = now()
      `);
    } catch (error) {
      log("warn", "checkout_rule.skip_not_recorded", { storeId, ruleId: s.ruleId }, error);
    }
  }
}

// Checkout fields

const fieldRow = z.object({
  id: col.uuid,
  kind: col.text,
  required: col.bool,
  label: z.unknown(),
  help: z.unknown(),
  position: col.int,
  enabled: col.bool,
  width: col.text,
  options: z.unknown(),
  sensitive: col.bool,
  bounds: z.unknown(),
  conditions: z.unknown(),
});

/** A number's or a date's bounds as stored (task 4); anything not a whole number is left out. */
function asBounds(v: unknown): FieldBounds | undefined {
  if (!v || typeof v !== "object") return undefined;
  const b = v as Record<string, unknown>;
  const whole = (n: unknown) => (typeof n === "number" && Number.isInteger(n) ? n : undefined);
  const min = whole(b.min);
  const max = whole(b.max);
  return { ...(min !== undefined && { min }), ...(max !== undefined && { max }) };
}

/** A tick list's options as stored; anything not of the shape is left out. */
const asOptions = (v: unknown): ChecklistOption[] =>
  Array.isArray(v)
    ? v.flatMap((o): ChecklistOption[] => {
        const r = (o ?? {}) as { id?: unknown; label?: unknown; none?: unknown };
        return typeof r.id === "string" ? [{ id: r.id, label: asWords(r.label), ...(r.none === true && { none: true }) }] : [];
      })
    : [];

export type FieldRow = CheckoutField & { position: number; enabled: boolean; width: FieldWidth; sensitive: boolean };

const placeRow = z.object({ id: col.uuid, position: col.int });

const asWords = (v: unknown): Words => {
  const w = (v ?? {}) as Partial<Words>;
  return { text: typeof w.text === "string" ? w.text : "", byLocale: w.byLocale && typeof w.byLocale === "object" ? w.byLocale : {} };
};

/**
 * The fields a shopper can be asked, read once per render (step 2.19, D1030): the cart's questions and its express button both ask. Never
 * inside a transaction: `placeOrder()` reads them in its own.
 */
export function shownCheckoutFields(storeId: string): Promise<FieldRow[]> {
  return perRequest("checkout-fields-on:" + storeId, () => listCheckoutFields(db(), storeId, { onlyOn: true }));
}

/** The store's checkout fields in order; `onlyOn` leaves out those switched off (what the shopper sees). */
export async function listCheckoutFields(runner: Runner, storeId: string, { onlyOn = false }: { onlyOn?: boolean } = {}): Promise<FieldRow[]> {
  const rows = await typedRows(
    fieldRow,
    sql`
      select id, kind, required, label, help, position, enabled, width, options, sensitive, bounds, conditions from commerce.checkout_fields
      where store_id = ${storeId}::uuid and (${!onlyOn} or enabled) order by position, created_at
    `,
    runner,
  );
  return rows.map((r) => ({
    id: r.id,
    kind: (CHECKOUT_FIELD_KINDS as readonly string[]).includes(r.kind) ? (r.kind as CheckoutFieldKind) : "text",
    required: r.required,
    label: asWords(r.label),
    help: r.help ? asWords(r.help) : null,
    position: r.position,
    enabled: r.enabled,
    width: r.width === "half" ? "half" : "full",
    ...(r.options !== null && { options: asOptions(r.options) }),
    sensitive: r.sensitive,
    ...(r.bounds !== null && r.bounds !== undefined && { bounds: asBounds(r.bounds) }),
    ...(Array.isArray(r.conditions) && r.conditions.length > 0 && { conditions: r.conditions as RuleCondition[] }),
  }));
}

export async function saveCheckoutField(member: Membership, id: string | null, raw: unknown): Promise<SaveRuleOutcome> {
  const parsed = fieldInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, problems: [...new Set(parsed.error.issues.map((i) => i.message))] };
  const f = parsed.data;
  const storeId = member.store.id;
  // Options (tasks 3 and 4): checked when given or when a question is made; a change without them keeps the ones it has, checked against the
  // kind it becomes (a tick list's None of these does not become a dropdown's option).
  if (!id || f.options !== undefined) {
    const problems = checklistProblems(f);
    if (problems.length > 0) return { ok: false, problems };
  } else if (hasOptions(f.kind)) {
    const had = await typedRow(z.object({ options: z.unknown() }), sql`select options from commerce.checkout_fields where store_id = ${storeId}::uuid and id = ${id}::uuid`);
    const problems = had ? checklistProblems({ kind: f.kind, options: had.options === null || had.options === undefined ? [] : asOptions(had.options) }) : [];
    if (problems.length > 0) return { ok: false, problems };
  }
  // A number's or a date's bounds (task 4): checked when given; a change without them keeps the ones it has while its kind stays.
  const boundsWrong = boundsProblems(f);
  if (boundsWrong.length > 0) return { ok: false, problems: boundsWrong };
  const bounds = hasBounds(f.kind) && f.bounds ? JSON.stringify(f.bounds) : null;
  // When it is asked (task 4): conditions of the store's own products, categories, tags and groups; [] asks it always (kept as none).
  if (f.conditions?.length) {
    const wrong = conditionProblems(await knownForSaving(storeId, f.conditions), f.conditions);
    if (wrong.length > 0) return { ok: false, problems: [...new Set(wrong)] };
  }
  const conditions = f.conditions === undefined ? undefined : f.conditions.length > 0 ? JSON.stringify(f.conditions) : null;
  const options = hasOptions(f.kind) && f.options ? JSON.stringify(f.options.map((o) => ({ id: o.id ?? randomUUID().slice(0, 8), label: o.label, ...(o.none && { none: true }) }))) : null;
  if (id) {
    const done = await db().execute(sql`
      update commerce.checkout_fields set kind = ${f.kind}, required = ${f.required}, label = ${JSON.stringify(f.label)}::jsonb,
        help = ${f.help ? JSON.stringify(f.help) : null}::jsonb, width = coalesce(${f.width ?? null}::text, width),
        options = case when ${f.kind} in ('checklist', 'select', 'radio') then coalesce(${options}::jsonb, options) end,
        sensitive = ${hasOptions(f.kind)} and coalesce(${f.sensitive ?? null}::boolean, sensitive),
        bounds = case when ${f.kind} in ('number', 'date') then coalesce(${f.bounds === undefined ? null : bounds}::jsonb, case when kind = ${f.kind} and ${f.bounds === undefined} then bounds end) end,
        conditions = case when ${conditions === undefined} then conditions else ${conditions ?? null}::jsonb end,
        updated_at = now()
      where store_id = ${storeId}::uuid and id = ${id}::uuid returning id
    `);
    if (done.length === 0) return { ok: false, problems: ["This field is gone."] };
    refreshBuyFacts(storeId);
    await audit(member.account.id, storeId, "shipping.checkout_field_changed", { kind: f.kind, required: f.required, ...(f.width && { width: f.width }) }, { target: { type: "checkout_field", id } });
    return { ok: true, id };
  }
  const [count] = await db().execute(sql`select count(*)::int as n from commerce.checkout_fields where store_id = ${storeId}::uuid`);
  if (Number(count?.n ?? 0) >= FIELDS_MAX) return { ok: false, problems: [`A checkout asks at most ${FIELDS_MAX} questions.`] };
  const [row] = await db().execute(sql`
    insert into commerce.checkout_fields (store_id, kind, required, label, help, width, options, sensitive, bounds, conditions, position)
    values (${storeId}::uuid, ${f.kind}, ${f.required}, ${JSON.stringify(f.label)}::jsonb, ${f.help ? JSON.stringify(f.help) : null}::jsonb, ${f.width ?? "full"},
      ${options}::jsonb, ${hasOptions(f.kind) && (f.sensitive ?? false)}, ${bounds}::jsonb, ${conditions ?? null}::jsonb,
      (select coalesce(max(position), -1) + 1 from commerce.checkout_fields where store_id = ${storeId}::uuid))
    returning id
  `);
  const made = String(row.id);
  refreshBuyFacts(storeId);
  await audit(member.account.id, storeId, "shipping.checkout_field_made", { kind: f.kind, required: f.required, width: f.width ?? "full", sensitive: f.sensitive ?? false }, { target: { type: "checkout_field", id: made } });
  return { ok: true, id: made };
}

export async function switchCheckoutField(member: Membership, id: string, on: boolean): Promise<void> {
  const done = await db().execute(sql`
    update commerce.checkout_fields set enabled = ${on}, updated_at = now() where store_id = ${member.store.id}::uuid and id = ${id}::uuid returning id
  `);
  refreshBuyFacts(member.store.id);
  if (done.length > 0) await audit(member.account.id, member.store.id, on ? "shipping.checkout_field_on" : "shipping.checkout_field_off", {}, { target: { type: "checkout_field", id } });
}

/**
 * Moves a question to place `to` (0 is first), the others keeping their order: the order the cart asks them in. The store's questions are
 * locked while their places are written, so two moves at once end in one order. False when the question is not the store's.
 */
export async function moveCheckoutField(member: Membership, id: string, to: number): Promise<boolean> {
  const storeId = member.store.id;
  const moved = await db().transaction(async (tx) => {
    const rows = await typedRows(
      placeRow,
      sql`select id, position from commerce.checkout_fields where store_id = ${storeId}::uuid order by position, created_at for update`,
      tx,
    );
    const order = movedTo(
      rows.map((r) => r.id),
      id,
      to,
    );
    if (!order) return null;
    const from = rows.findIndex((r) => r.id === id);
    for (const [i, fieldId] of order.entries()) {
      if (rows.find((r) => r.id === fieldId)?.position === i) continue;
      await tx.execute(sql`update commerce.checkout_fields set position = ${i}, updated_at = now() where store_id = ${storeId}::uuid and id = ${fieldId}::uuid`);
    }
    return { from, to: order.indexOf(id) };
  });
  if (!moved) return false;
  if (moved.from !== moved.to) await audit(member.account.id, storeId, "shipping.checkout_field_moved", moved, { target: { type: "checkout_field", id } });
  return true;
}

export async function deleteCheckoutField(member: Membership, id: string): Promise<void> {
  const done = await db().execute(sql`delete from commerce.checkout_fields where store_id = ${member.store.id}::uuid and id = ${id}::uuid returning id`);
  refreshBuyFacts(member.store.id);
  if (done.length > 0) await audit(member.account.id, member.store.id, "shipping.checkout_field_deleted", {}, { target: { type: "checkout_field", id } });
}

/** Keeps the shopper's answers on the open cart (already checked by `cleanAnswers()`); `placeOrder()` copies them. */
export async function setCartAnswers(storeId: string, cartId: string, answers: unknown[]): Promise<void> {
  await db().execute(sql`
    update commerce.carts set checkout_answers = ${answers.length > 0 ? JSON.stringify(answers) : null}::jsonb, updated_at = now()
    where store_id = ${storeId}::uuid and id = ${cartId}::uuid and status = 'open'
  `);
}

/** What the checkout asks this cart (D357): the fields that are on, in the cart's language, and the answers the cart holds. */
export async function checkoutQuestionsFor(
  storeId: string,
  locale: string,
  cartId: string | null,
  market: Pick<Market, "code" | "conversion">,
  customerId: string | null = null,
): Promise<{ fields: ShownField[]; answers: Record<string, AnswerInput> }> {
  // Only the questions this basket is asked (task 4: a question's conditions).
  const fields = await askedOf(await shownCheckoutFields(storeId), db(), storeId, cartId, market, { customerId });
  if (fields.length === 0) return { fields: [], answers: {} };
  const [cart] = cartId
    ? await db().execute(sql`select checkout_answers from commerce.carts where store_id = ${storeId}::uuid and id = ${cartId}::uuid`)
    : [];
  // A date's earliest and latest day are counted from the store's own today (task 4).
  const today = fields.some((f) => f.kind === "date") ? await storeToday(storeId) : undefined;
  return { fields: fields.map((f) => shownField(f, locale, today)), answers: answersByField(cart?.checkout_answers) };
}

/** The store's today (`YYYY-MM-DD`) in its own time zone. */
export async function storeToday(storeId: string): Promise<string> {
  const row = await typedRow(z.object({ time_zone: col.text }), sql`select time_zone from commerce.stores where id = ${storeId}::uuid`);
  return todayInZone(storeZoneOf(row?.time_zone));
}

/** What the rule editor offers (D357): the store's delivery options in every country (named with the country), products, categories, tags, groups. */
export async function ruleChoices(storeId: string, locale: string) {
  const [options, products, terms, tiers] = await Promise.all([
    db().execute(sql`
      select 'method:' || id::text as id, market_code, name from commerce.shipping_methods where store_id = ${storeId}::uuid
      union all
      select 'pickup:' || po.id::text, po.market_code, l.name
      from commerce.pickup_options po join commerce.store_locations l on l.store_id = po.store_id and l.id = po.location_id
      where po.store_id = ${storeId}::uuid
      union all
      select 'local:' || id::text, market_code, name from commerce.local_delivery_areas where store_id = ${storeId}::uuid
      order by 2, 3
    `),
    db().execute(sql`
      select p.id, coalesce((select t.title from commerce.product_translations t where t.store_id = p.store_id and t.product_id = p.id
        order by (t.locale = ${locale}) desc, t.locale limit 1), p.handle) as title
      from commerce.products p where p.store_id = ${storeId}::uuid and p.status <> 'archived'
      order by 2 limit 500
    `),
    db().execute(sql`
      select id, kind, name from commerce.terms where store_id = ${storeId}::uuid and content_type = 'product' order by kind, position, name
    `),
    db().execute(sql`select id, name from commerce.customer_tiers where store_id = ${storeId}::uuid order by name`),
  ]);
  return {
    options: options.map((o) => ({ id: String(o.id), label: `${String(o.market_code).trim()} · ${String(o.name)}` })),
    products: products.map((p) => ({ id: String(p.id), label: String(p.title) })),
    categories: terms.filter((t) => t.kind === "category").map((t) => ({ id: String(t.id), label: String(t.name) })),
    tags: terms.filter((t) => t.kind === "tag").map((t) => ({ id: String(t.id), label: String(t.name) })),
    groups: tiers.map((t) => ({ id: String(t.id), label: String(t.name) })),
  };
}
