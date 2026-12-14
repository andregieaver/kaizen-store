"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";

import {
  addToCart,
  type AddToCartState,
} from "@/app/s/[store]/[market]/(shop)/cart/actions";
import { withoutVat, type StoreAudience } from "@/lib/b2b";
import { formatMoney, type PriceDecimals } from "@/lib/money";
import { withWords, type PriceWords } from "@/lib/price-words";
import type { PriceVat } from "@/lib/pricing";
import type { QuantityRule } from "@/lib/quantity-rules";
import { planPrice } from "@/lib/subscriptions";

import { AffiliateField } from "./affiliate-field";
import { RecommendField } from "./recommend-field";
import type { AddToCartLabels } from "./add-to-cart";
import { useBuyer } from "./buyer";
import { useOpenCartAfterAdd } from "./cart-drawer";
import { useFlyAfterAdd } from "./fly-after-add";
import { useChosenPlan } from "./purchase-options";
import { Dropdown } from "./dropdown";
import { MovedToBody } from "./moved-to-body";
import { HidingBottomBar } from "./store-chrome";
import { useVariantChoice } from "./variant-chosen";
import { useKeepFocus } from "./keep-focus";
import { useQuantityChoice } from "./quantity-choice";
import {
  QuantityStepper,
  type QuantityStepperLabels,
} from "./quantity-stepper";

export type BarVariant = {
  id: string;
  label: string;
  amountMinor: number;
  available: boolean;
  /** Said when the cart holds as many as one line may (a variant on backorder, D172). */
  capped?: string;
  image?: { url: string; alt: string } | null;
  /** Its quantity rule (D323) where the shopper chooses how many (D430); absent adds one, which the cart makes the rule's minimum. */
  rule?: QuantityRule;
};

const initial: AddToCartState = { outcome: "idle", quantity: 0 };

/**
 * A product page's bottom bar on phones (D30): the price and add to cart,
 * always at the thumb. With several variants, the shopper picks one here;
 * the purchase option chosen on the page applies, as for the page's buttons.
 * Where the shopper chooses how many (D430), a second row holds the chooser,
 * sharing its number with the buy box's, beside Add to cart.
 */
export function ProductBar({
  store,
  market,
  cartHref,
  redraw = false,
  currency,
  locale,
  vat,
  storeAudience,
  variants,
  labels,
  openCart = false,
  choosesOnPage = false,
  decimals,
  words,
  quantity,
}: {
  store: string;
  market: string;
  cartHref: string;
  /** The page draws the cart (a basket note, the cart's own upsells): the add redraws it (bloat review step 2.4). */
  redraw?: boolean;
  currency: string;
  locale: string;
  /** Prices as the store shows them (B2B): businesses see them without VAT. */
  vat: PriceVat;
  storeAudience: StoreAudience;
  variants: BarVariant[];
  /** Open the slide-out cart once added (D64). */
  openCart?: boolean;
  labels: AddToCartLabels & {
    chooseVariant: string;
    soldOut: string;
    goCart: string;
    /** A price of nothing (D913). */ free?: string;
  };
  /** Each option is chosen in a list of its own on the page (D320): the bar names the variant chosen there and adds it, with no list of every variant. */
  choosesOnPage?: boolean;
  /** The market's way with a whole amount's decimals (D429). */
  decimals?: PriceDecimals;
  /** The owner's words around the product's price (D429), in the shopper's language. */
  words?: PriceWords;
  /** The quantity chooser (D430), for each variant with a `rule`: − and + beside the number, or the number alone. */
  quantity?: { buttons: boolean; labels: QuantityStepperLabels };
}) {
  const [state, action, pending] = useActionState(addToCart, initial);
  const keepFocus = useKeepFocus(pending);
  useOpenCartAfterAdd(openCart, cartHref, state);
  const form = useRef<HTMLFormElement>(null);
  useFlyAfterAdd(state, form, openCart);
  const plan = useChosenPlan();
  const buyer = useBuyer(storeAudience);
  // The variant chosen on the page, so the bar adds the same one.
  const [chosen, setChosen] = useVariantChoice(
    (variants.find((v) => v.available) ?? variants[0])?.id ?? "",
  );
  // The outcome shows for a few seconds, then the price again.
  const [expired, setExpired] = useState<AddToCartState | null>(null);
  const shown = state.outcome !== "idle" && expired !== state;
  const variant = variants.find((v) => v.id === chosen);

  useEffect(() => {
    if (state.outcome === "idle") return;
    const timer = window.setTimeout(() => setExpired(state), 4000);
    return () => window.clearTimeout(timer);
  }, [state]);

  if (!variant) return null;
  // The variant's rule where the shopper chooses how many (D430).
  const counted =
    quantity && variant.rule ? { rule: variant.rule, offer: quantity } : null;
  const money = (v: BarVariant) => {
    // An option for one variant (D911) prices only that variant.
    const fits = plan && (!plan.variantId || plan.variantId === v.id);
    const amount = fits
      ? planPrice(v.amountMinor, plan.discountPercent)
      : v.amountMinor;
    if (amount === 0 && labels.free) return labels.free;
    return withWords(
      formatMoney(
        vat.shown !== "incl" && buyer === "business"
          ? withoutVat(amount, vat.rate)
          : amount,
        currency,
        locale,
        { decimals },
      ),
      words,
    );
  };
  const message =
    state.outcome === "added"
      ? labels.added
      : state.outcome === "capped"
        ? (variant.capped ?? labels.capped)
        : state.outcome === "unavailable"
          ? labels.unavailable
          : state.outcome === "plan_conflict"
            ? labels.planConflict
            : state.outcome === "error"
              ? labels.tryAgain
              : null;

  return (
    <MovedToBody>
      <HidingBottomBar product>
        <form
          ref={form}
          action={action}
          onSubmit={keepFocus}
          className={`relative flex gap-x-3 gap-y-2 px-4 py-3 ${counted ? "flex-wrap items-end" : "items-center"}`}
        >
          <input type="hidden" name="store" value={store} />
          <input type="hidden" name="market" value={market} />
          <input type="hidden" name="variantId" value={variant.id} />
          {redraw && <input type="hidden" name="redraw" value="1" />}
          {!counted && <input type="hidden" name="quantity" value="1" />}
          <AffiliateField store={store} />
          <RecommendField />
          {plan && <input type="hidden" name="sellingPlanId" value={plan.id} />}
          <div
            className={`min-w-0 flex-1 ${counted ? "basis-full" : ""}`}
            aria-live="polite"
          >
            {shown && message ? (
              <p className="text-sm">
                {message}{" "}
                {(state.outcome === "added" || state.outcome === "capped") && (
                  <Link href={cartHref} className="font-medium underline">
                    {labels.goCart}
                  </Link>
                )}
              </p>
            ) : variants.length > 1 && choosesOnPage ? (
              <p className="flex min-w-0 items-baseline gap-2 text-sm">
                <span className="truncate">{variant.label}</span>
                <span className="shrink-0 font-semibold">
                  {variant.available ? money(variant) : labels.soldOut}
                </span>
              </p>
            ) : variants.length > 1 ? (
              <Dropdown
                label={labels.chooseVariant}
                hideLabel
                size="compact"
                placement="up"
                spanParent
                value={chosen}
                onChange={setChosen}
                options={variants.map((v) => ({
                  value: v.id,
                  label: v.label,
                  image: v.image,
                  detail: v.available ? money(v) : labels.soldOut,
                  disabled: !v.available,
                }))}
              />
            ) : (
              <p className="font-semibold">{money(variant)}</p>
            )}
          </div>
          {counted && (
            <BarQuantity
              key={variant.id}
              variantId={variant.id}
              rule={counted.rule}
              offer={counted.offer}
              disabled={!variant.available}
            />
          )}
          <button
            type="submit"
            disabled={!variant.available || pending}
            className={`min-h-11 shrink-0 button-primary px-5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40 ${counted ? "flex-1" : ""}`}
          >
            {!variant.available
              ? labels.soldOut
              : pending
                ? labels.adding
                : labels.addToCart}
          </button>
        </form>
      </HidingBottomBar>
    </MovedToBody>
  );
}

/** The bar's quantity chooser (D430): the buy box's number, so either adds the same; "Quantity" said to a screen reader only. */
function BarQuantity({
  variantId,
  rule,
  offer,
  disabled,
}: {
  variantId: string;
  rule: QuantityRule;
  offer: { buttons: boolean; labels: QuantityStepperLabels };
  disabled: boolean;
}) {
  const [n, setN] = useQuantityChoice(variantId, rule);
  return (
    <QuantityStepper
      rule={rule}
      value={n}
      onChange={setN}
      labels={offer.labels}
      buttons={offer.buttons}
      disabled={disabled}
      hideLabel
      compact
    />
  );
}
