import { DiscountEditor, type DiscountDraft } from "@/components/admin/discount-editor";
import type { StoreDiscount } from "@/lib/discounts";
import { wallClock } from "@/lib/page-schedules";
import { formatPriceInput } from "@/lib/product-input";
import { mainCurrency } from "@/lib/markets";
import type { Store } from "@/server/stores";
import { customerEmailsOf, listProductChoices } from "@/server/discounts";
import { listTerms } from "@/server/taxonomy";
import { listTiers } from "@/server/customer-tiers";
import { listSegments } from "@/server/segments";

import { saveDiscountAction } from "./actions";
import { featureOn } from "@/lib/store-features";
import { endsAtLocal, OFFERS, type OfferKey } from "@/lib/discount-offers";

/** `datetime-local` text for a time on the store's clock, as `saveDiscount()` reads it back (D786). */
function localText(iso: string | null, timeZone: string): string {
  if (!iso) return "";
  const { day, time } = wallClock(iso, timeZone);
  return `${day}T${time}`;
}

/** The editor for a new code or an existing one, with the store's markets and products. */
export async function DiscountForm({
  store,
  discount,
  offer,
}: {
  store: Store;
  discount: (StoreDiscount & { used: number }) | null;
  /** A ready offer from the Coupons page (round 9, D630) that fills in a new code. */
  offer?: OfferKey | null;
}) {
  const [products, terms, tiers, emails, segments] = await Promise.all([
    listProductChoices(store.id, store.markets[0]?.locale ?? "nb-NO"),
    listTerms({ storeId: store.id, contentType: "product" }),
    listTiers(store.id),
    customerEmailsOf(store.id, discount?.customerIds ?? []),
    listSegments(store.id),
  ]);
  const currency = (code: string) => store.markets.find((m) => m.code === code)?.currency ?? mainCurrency(store);
  const texts = (values: Record<string, number>) =>
    Object.fromEntries(Object.entries(values).map(([code, minor]) => [code, formatPriceInput(minor, currency(code))]));
  const initial: DiscountDraft = discount
    ? {
        code: discount.code,
        kind: discount.kind,
        percent: discount.kind === "percent" ? String(discount.percent) : "10",
        amounts: texts(discount.amounts),
        minSubtotals: texts(discount.minSubtotals),
        productIds: discount.productIds,
        recurring: discount.recurring,
        startsAt: localText(discount.startsAt, store.timeZone),
        endsAt: localText(discount.endsAt, store.timeZone),
        usageLimit: discount.usageLimit === null ? "" : String(discount.usageLimit),
        oncePerCustomer: discount.oncePerCustomer,
        active: discount.active,
        termIds: discount.termIds,
        minQuantity: discount.minQuantity === null ? "" : String(discount.minQuantity),
        tierIds: discount.tierIds,
        customerEmails: emails.join("\n"),
        uniqueCodes: discount.uniqueCodes,
        combinesWith: discount.combinesWith,
        combinesWithCampaigns: discount.combinesWithCampaigns,
        segmentId: discount.segmentId,
      }
    : {
        code: "",
        kind: "percent",
        percent: "10",
        amounts: {},
        minSubtotals: {},
        productIds: null,
        recurring: false,
        startsAt: "",
        endsAt: "",
        usageLimit: "",
        oncePerCustomer: false,
        active: true,
        termIds: [],
        minQuantity: "",
        tierIds: [],
        customerEmails: "",
        uniqueCodes: false,
        combinesWith: [],
        combinesWithCampaigns: true,
        segmentId: null,
        ...(offer ? offerDraft(OFFERS[offer], store) : {}),
      };
  return (
    <DiscountEditor
      initial={initial}
      markets={store.markets.map((m) => ({ code: m.code, name: m.name, currency: m.currency }))}
      products={products}
      terms={terms.map((t) => ({ id: t.id, name: t.name, kind: t.kind, parentId: t.parentId }))}
      tiers={tiers.map((t) => ({ id: t.id, name: t.name, active: t.active }))}
      segments={segments.map((s) => ({ id: s.id, name: s.name }))}
      used={discount?.used ?? 0}
      save={saveDiscountAction.bind(null, store.slug, discount?.id ?? null)}
      back={`/admin/${store.slug}/discounts`}
      subscriptions={featureOn(store, "subscriptions")}
      shipping={featureOn(store, "shipping")}
    />
  );
}

/** What a ready offer fills in: money in the main currency's markets only, the rest left for the owner. */
function offerDraft(o: (typeof OFFERS)[OfferKey], store: Store): Partial<DiscountDraft> {
  const main = mainCurrency(store);
  const inMain = (major: number) =>
    Object.fromEntries(store.markets.filter((m) => m.currency === main).map((m) => [m.code, formatPriceInput(major * 100, main)]));
  return {
    code: o.code,
    kind: o.kind,
    ...(o.percent !== undefined && { percent: String(o.percent) }),
    ...(o.amountMajor !== undefined && { amounts: inMain(o.amountMajor) }),
    ...(o.minSubtotalMajor !== undefined && { minSubtotals: inMain(o.minSubtotalMajor) }),
    ...(o.oncePerCustomer && { oncePerCustomer: true }),
    ...(o.endsInDays !== undefined && { endsAt: endsAtLocal(o.endsInDays, store.timeZone) }),
  };
}
