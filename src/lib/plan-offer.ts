import { AB_TESTS_MOST, type LimitKey } from "./limits";
import { cardCampaignPrice, type PublicCampaign } from "./plan-campaigns";
import { featureGroups, type PlanFeature } from "./plan-features";
import type { PlanInterval } from "./plans";

/**
 * Kaizen's plans as a visitor's page shows them (D142): the active plans with their prices and what they
 * include, shaped into cards and a comparison table. Pure: `src/server/public-plans.ts` reads the data,
 * `PlansSection` draws what is made here, and the builder's stand-in uses the same shapes.
 */

export type PublicPrice = { currency: string; interval: PlanInterval; amountMinor: number };

export type PublicPlan = {
  id: string;
  name: string;
  description: string;
  saleFeeBps: number;
  position: number;
  /** Active prices only. */
  prices: PublicPrice[];
  /** The ids of the features it includes. */
  featureIds: string[];
  /** Its limits that are set (D314), in `LIMIT_KEYS` order; null is unlimited. Absent from older data. */
  limits?: { key: LimitKey; value: number | null }[];
};

export type PublicPlans = {
  plans: PublicPlan[];
  features: Omit<PlanFeature, "planIds">[];
  /** The ECB's latest rate of each currency, units per euro (D481): the AI a plan includes is in euros, and shown in the page's currency. */
  euroRates?: Record<string, number>;
  /** The campaign running now (D524), if any: a timed price on the plans it names. */
  campaign?: PublicCampaign | null;
};

export type PlanCardPrice = { amountMinor: number; currency: string; interval: PlanInterval };

export type PlanCard = {
  id: string;
  name: string;
  description: string;
  saleFeeBps: number;
  /** The price each card leads with, and the other one under it when the block shows both. */
  main: PlanCardPrice;
  other: PlanCardPrice | null;
  /** Whole percent a year's price saves against twelve months, when both exist, it is at least 1, and the yearly price is shown. */
  yearlySavingPercent: number | null;
  features: { id: string; name: string; description: string }[];
  /** What the plan includes of its limits (D314). */
  limits: { key: LimitKey; value: number | null }[];
  highlighted: boolean;
  /**
   * The main price under the running campaign (D524), and for how long: `once` the first payment, a number of months, or `forever`; null
   * when no campaign gives on this plan in this currency.
   */
  campaign: { amountMinor: number; lasts: "once" | "forever" | number } | null;
  /**
   * What the card leads with, monthly or yearly alike: a month's price (a yearly price shown as its twelfth), and under it what a
   * year comes to (twelve monthly payments, or the yearly price), both with the campaign's price where it gives; `regularMonthMinor`
   * is the month without the campaign, struck through beside a campaign that lasts.
   */
  display: { monthMinor: number; regularMonthMinor: number; yearMinor: number; billed: PlanInterval };
};

/**
 * A card's month and year (D481, the pricing table led by the month): a yearly price is divided by twelve, rounded to the minor
 * unit; a monthly price is the month, and its year is the first year's twelve payments, the campaign's for as long as it lasts.
 */
export function cardDisplay(main: PlanCardPrice, campaign: PlanCard["campaign"]): PlanCard["display"] {
  const paid = campaign?.amountMinor ?? main.amountMinor;
  if (main.interval === "year") {
    return { monthMinor: Math.round(paid / 12), regularMonthMinor: Math.round(main.amountMinor / 12), yearMinor: paid, billed: "year" };
  }
  const months = !campaign ? 0 : campaign.lasts === "forever" ? 12 : campaign.lasts === "once" ? 1 : Math.min(campaign.lasts, 12);
  return { monthMinor: paid, regularMonthMinor: main.amountMinor, yearMinor: paid * months + main.amountMinor * (12 - months), billed: "month" };
}

/** How long a campaign's price lasts on a price of this interval: months on a yearly price are its first payment, up to twelve. */
export function campaignLasts(c: Pick<PublicCampaign, "duration" | "durationMonths">, interval: PlanInterval): "once" | "forever" | number {
  if (c.duration === "forever") return "forever";
  if (c.duration === "once") return "once";
  const months = c.durationMonths ?? 1;
  return interval === "year" && months <= 12 ? "once" : months;
}

/**
 * The currency to show: the one asked for if any plan has a price in it, else the one most plans have a
 * price in (the first alphabetically on a tie), or null when no plan has a price.
 */
export function offerCurrency(plans: PublicPlan[], wanted?: string): string | null {
  const counts = new Map<string, number>();
  for (const plan of plans) {
    for (const currency of new Set(plan.prices.map((price) => price.currency))) counts.set(currency, (counts.get(currency) ?? 0) + 1);
  }
  if (wanted && counts.has(wanted)) return wanted;
  const ranked = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return ranked[0]?.[0] ?? null;
}

/** Whole percent a yearly price saves against twelve monthly ones; null when it saves under 1 % (or costs more). */
export function yearlySaving(monthlyMinor: number, yearlyMinor: number): number | null {
  if (monthlyMinor <= 0 || yearlyMinor <= 0) return null;
  const percent = Math.round((1 - yearlyMinor / (monthlyMinor * 12)) * 100);
  return percent >= 1 ? percent : null;
}

/**
 * The cards: plans with a price in the currency, in the platform's order. With an interval chosen a card
 * leads with that price (or the other if it has only that); without one it leads with the monthly price and
 * shows the yearly one under it.
 */
export function planCards(
  data: PublicPlans,
  options: { currency?: string; interval?: PlanInterval; highlightId?: string },
): { currency: string | null; cards: PlanCard[] } {
  const ordered = [...data.plans].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
  const currency = offerCurrency(ordered, options.currency);
  if (!currency) return { currency: null, cards: [] };
  const featuresById = new Map(data.features.map((f) => [f.id, f]));
  const cards: PlanCard[] = [];
  for (const plan of ordered) {
    const monthly = plan.prices.find((p) => p.currency === currency && p.interval === "month");
    const yearly = plan.prices.find((p) => p.currency === currency && p.interval === "year");
    const first = options.interval === "year" ? (yearly ?? monthly) : (monthly ?? yearly);
    if (!first) continue;
    const other = options.interval ? null : first === monthly ? (yearly ?? null) : null;
    const campaign = (() => {
      const price = cardCampaignPrice(data.campaign, plan.id, first.amountMinor, currency, first.interval);
      return price === null || !data.campaign ? null : { amountMinor: price, lasts: campaignLasts(data.campaign, first.interval) };
    })();
    cards.push({
      id: plan.id,
      name: plan.name,
      description: plan.description,
      saleFeeBps: plan.saleFeeBps,
      main: first,
      other,
      // Said where the yearly price shows: under the monthly one, or leading the card.
      yearlySavingPercent: monthly && yearly && (!options.interval || first === yearly) ? yearlySaving(monthly.amountMinor, yearly.amountMinor) : null,
      features: plan.featureIds
        .map((id) => featuresById.get(id))
        .filter((f): f is NonNullable<typeof f> => Boolean(f))
        .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name))
        .map((f) => ({ id: f.id, name: f.name, description: f.description })),
      limits: shownLimits(plan.limits ?? []),
      highlighted: plan.id === options.highlightId,
      campaign,
      display: cardDisplay(first, campaign),
    });
  }
  return { currency, cards };
}

/** The most a yearly price saves among the cards, for the switch between monthly and yearly; null when none saves. */
export function bestYearlySaving(cards: readonly PlanCard[]): number | null {
  const savings = cards.map((card) => card.yearlySavingPercent).filter((p): p is number => p !== null);
  return savings.length > 0 ? Math.max(...savings) : null;
}

/** The comparison table: the features by category, and for each whether each shown card's plan includes it. */
export function comparisonTable(
  data: PublicPlans,
  cards: PlanCard[],
): { category: string; rows: { id: string; name: string; description: string; included: boolean[] }[] }[] {
  const granted = new Map(data.plans.map((plan) => [plan.id, new Set(plan.featureIds)]));
  // A table where no shown plan includes anything is a matrix not filled in yet (Platform, Plans, Features), not a plan without
  // checkout: it is left out, rather than saying "Not included" in every cell.
  if (!cards.some((card) => (granted.get(card.id)?.size ?? 0) > 0)) return [];
  return featureGroups(data.features.map((f) => ({ ...f, planIds: [] }))).map((group) => ({
    category: group.category,
    rows: group.features.map((f) => ({
      id: f.id,
      name: f.name,
      description: f.description,
      included: cards.map((card) => granted.get(card.id)?.has(f.id) ?? false),
    })),
  }));
}

/** What the page builder offers to choose among for the Plans component (D142): each active plan and the currencies it has a price in. */
export type PlanChoice = { id: string; name: string; currencies: string[] };

export function planChoices(data: PublicPlans): PlanChoice[] {
  return [...data.plans]
    .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name))
    .map((plan) => ({ id: plan.id, name: plan.name, currencies: [...new Set(plan.prices.map((price) => price.currency))].sort() }));
}

/** Every currency some plan has a price in, sorted. */
export function planCurrencies(choices: PlanChoice[]): string[] {
  return [...new Set(choices.flatMap((choice) => choice.currencies))].sort();
}

/**
 * A plan's limits as its card says them: running A/B tests (D148 phase 21) are not said at 0 (the plan has none), and "unlimited" is the
 * engine's five, which is the most any store runs.
 */
export function shownLimits(limits: { key: LimitKey; value: number | null }[]): { key: LimitKey; value: number | null }[] {
  return limits.flatMap((limit) => {
    if (limit.key !== "ab_tests_running") return [limit];
    if (limit.value === 0) return [];
    return [{ key: limit.key, value: Math.min(limit.value ?? AB_TESTS_MOST, AB_TESTS_MOST) }];
  });
}
