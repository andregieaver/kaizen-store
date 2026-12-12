import { withoutVat } from "@/lib/b2b";
import type { Messages } from "@/lib/i18n";
import { formatMoney, type PriceDecimals } from "@/lib/money";
import { afterAmount, beforeAmount, type PriceWords } from "@/lib/price-words";
import type { PriceVat, PriceView } from "@/lib/pricing";
import { unitPrice, unitPriceShown, type ShownMeasure, type UnitPriceResult } from "@/lib/unit-price";
import { unitLabelsOf, unitPriceWords, type UnitLabels, type UnitWords } from "@/lib/unit-price-text";

/** The VAT labels, and the word for a price of nothing (D913: "Free"), which an amount says only where its caller asks (`free`). */
export type VatLabels = { vatIncluded: string; vatExcluded: string; freeGift?: string };

/**
 * An amount kept with VAT, as the store shows it (B2B): with VAT, without,
 * or both, with the page's first script showing the one for the shopper's
 * kind (`for-private`, `for-business` in globals.css). A product's price may
 * have the owner's words around the amount (D429), before the VAT label.
 */
export function VatAmount({
  amountMinor,
  currency,
  locale,
  vat,
  labels,
  label = true,
  decimals,
  words,
  free,
}: {
  amountMinor: number;
  currency: string;
  locale: string;
  vat: PriceVat;
  labels: VatLabels;
  /** Whether to say "incl. VAT" or "excl. VAT" after it. */
  label?: boolean;
  /** The shopper's market's way with a whole amount's decimals (D429); absent keeps them. */
  decimals?: PriceDecimals;
  /** The owner's words before and after a product's price (D429), never a line's or a total's. */
  words?: PriceWords;
  /**
   * The word for a price of nothing (D913): a product's, a purchase option's or a plan's own price at 0 says "Free", with no VAT label or words
   * around it. Only where the caller passes it: a total, a line's VAT or a reference is a sum, and stays one.
   */
  free?: string;
}) {
  if (free && amountMinor === 0) return <>{free}</>;
  const shown = (excl: boolean) => (
    <>
      {words?.prefix && (
        <span className="font-normal" data-price-prefix="">
          {beforeAmount(words.prefix)}
        </span>
      )}
      {/* The space before the VAT label in the amount's own text: one text, no marker between two in the page (D965). */}
      {formatMoney(excl ? withoutVat(amountMinor, vat.rate) : amountMinor, currency, locale, { decimals }) + (label && !words?.suffix ? " " : "")}
      {words?.suffix && (
        <span className="font-normal" data-price-suffix="">
          {afterAmount(words.suffix)}
        </span>
      )}
      {label && words?.suffix && " "}
      {label && <span className="text-sm font-normal text-muted">{excl ? labels.vatExcluded : labels.vatIncluded}</span>}
    </>
  );
  if (vat.shown !== "choice") return shown(vat.shown === "excl");
  return (
    <>
      <span className="for-private">{shown(false)}</span>
      <span className="for-business">{shown(true)}</span>
    </>
  );
}

/** One unit price, drawn for the eye and said for a screen reader (D160): "199,60 kr/kg", "Unit price: 199,60 kr per kg". */
function UnitFigure({
  result,
  currency,
  locale,
  labels,
  decimals,
}: {
  result: UnitPriceResult | undefined;
  currency: string;
  locale: string;
  labels: UnitLabels;
  decimals?: PriceDecimals;
}) {
  if (!result?.ok) return null;
  const words = unitPriceWords(result, currency, locale, labels, { decimals });
  return (
    <>
      <span aria-hidden="true">{words.text}</span>
      <span className="sr-only">{words.spoken}</span>
    </>
  );
}

/**
 * The price per kg, litre, metre, m² or piece under a price (D160), worked out by `unitPrice()` from the price as this
 * surface shows it: with VAT, without it (netted and rounded first), or both for a store selling to both, inside
 * `for-private` / `for-business` like `VatAmount`. It says nothing about VAT itself (the price above does), and
 * nothing at all when there is no content or the figure cannot be stated (equal to the price, free). `amountMinor` is
 * the price charged, never the 30-day reference.
 */
export function UnitLine({
  amountMinor,
  currency,
  locale,
  vat,
  measure,
  labels,
  inline = false,
  decimals,
}: {
  amountMinor: number;
  currency: string;
  locale: string;
  vat: PriceVat;
  measure: ShownMeasure | null;
  labels: UnitLabels;
  /** Drawn as a block of its own inside inline content (a link, a card), so no paragraph. */
  inline?: boolean;
  /** The shopper's market's way with a whole amount's decimals (D429). */
  decimals?: PriceDecimals;
}) {
  if (!measure) return null;
  const Wrapper = inline ? "span" : "p";
  const className = inline ? "block text-xs text-muted" : "text-sm text-muted";
  const shown = unitPriceShown(amountMinor, vat, measure, measure.base);
  const figure = (result: UnitPriceResult | undefined) => <UnitFigure result={result} currency={currency} locale={locale} labels={labels} decimals={decimals} />;
  if (vat.shown === "choice") {
    if (!shown.incl?.ok && !shown.excl?.ok) return null;
    return (
      <Wrapper className={className} data-unit-price="">
        <span className="for-private">{figure(shown.incl)}</span>
        <span className="for-business">{figure(shown.excl)}</span>
      </Wrapper>
    );
  }
  const only = vat.shown === "excl" ? shown.excl : shown.incl;
  if (!only?.ok) return null;
  return (
    <Wrapper className={className} data-unit-price="">
      {figure(only)}
    </Wrapper>
  );
}

/**
 * A line's unit price in the cart, at checkout, on the order page and in a list (D160): `shownMinor` is one unit's price
 * as that line shows it (without VAT for a business buyer there), `measure` what was in it. It does not depend on the
 * quantity. Nothing for no content, a gift or a free line.
 */
export function LineUnitPrice({
  shownMinor,
  measure,
  gift = false,
  currency,
  locale,
  m,
  decimals,
}: {
  shownMinor: number | null;
  measure: ShownMeasure | null;
  gift?: boolean;
  currency: string;
  locale: string;
  m: Pick<Messages, "unitPrice">;
  /** The shopper's market's way with a whole amount's decimals (D429). */
  decimals?: PriceDecimals;
}) {
  if (!measure || gift || shownMinor === null) return null;
  const result = unitPrice(shownMinor, measure, measure.base);
  if (!result.ok) return null;
  return (
    <span className="block text-sm text-muted" data-unit-price="">
      <UnitFigure result={result} currency={currency} locale={locale} labels={unitLabelsOf(m)} decimals={decimals} />
    </span>
  );
}

/**
 * A price, with or without VAT as the store shows it. When the price is a
 * genuine reduction, the lowest price of the previous 30 days is shown
 * beside it, as the law requires.
 */
export function Price({
  price,
  locale,
  m,
  from = false,
  large = false,
  yours = false,
  textRole,
}: {
  price: PriceView;
  locale: string;
  /** The words it says: a product grid's tiles in the browser hand it only these (bloat review step 2.10). */
  m: Pick<Messages, "fromPrice" | "yourPrice" | "priorPrice"> & VatLabels & UnitWords;
  from?: boolean;
  large?: boolean;
  /** The buyer's own price from their price list (D321): named so, never drawn as a reduction (its reference is null). */
  yours?: boolean;
  /** The kind of text the figure is in a component's typography (D179: `data-kz-text`, a content grid's `price`). */
  textRole?: string;
}) {
  return (
    <div>
      <p className={large ? "text-2xl font-semibold" : "font-semibold"} data-kz-text={textRole}>
        {from && <span className="font-normal">{m.fromPrice} </span>}
        {yours && <span className="font-normal">{m.yourPrice}: </span>}
        {/* The owner's words (D429) sit around the amount, inside the automatic labels: "From Kun 499 kr/stk incl. VAT". */}
        <VatAmount
          amountMinor={price.amountMinor}
          currency={price.currency}
          locale={locale}
          vat={price.vat}
          labels={m}
          decimals={price.decimals}
          words={price.words}
          // Free (D913) where the product's setting says so, unless other variants cost more: "From" then keeps its amount.
          free={from || price.free === false ? undefined : m.freeGift}
        />
      </p>
      {price.referenceMinor !== null && (
        <p className="text-sm text-muted">
          {`${m.priorPrice}: `}
          <VatAmount
            amountMinor={price.referenceMinor}
            currency={price.currency}
            locale={locale}
            vat={price.vat}
            labels={m}
            label={false}
            decimals={price.decimals}
          />
        </p>
      )}
      <UnitLine
        amountMinor={price.amountMinor}
        currency={price.currency}
        locale={locale}
        vat={price.vat}
        measure={price.measure}
        labels={unitLabelsOf(m)}
        decimals={price.decimals}
      />
    </div>
  );
}
