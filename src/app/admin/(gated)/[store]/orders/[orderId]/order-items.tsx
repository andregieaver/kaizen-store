import { Thumb } from "@/components/admin/home/home-parts";
import { AdminLink } from "@/components/admin/ui/link";
import { ReferralDiscountRow } from "@/components/admin/order-affiliate";
import { BonusEarnedRow, BonusUsedRow } from "@/components/admin/order-bonus";
import { VatReliefRow } from "@/components/admin/vat-treatment-panel";
import { bookingWhen } from "@/lib/booking-text";
import { takenFromWords } from "@/lib/inventory-admin";
import { percentText } from "@/lib/customer-tiers";
import { t } from "@/lib/i18n";
import { componentsText } from "@/lib/bundles";
import { listCartAdds } from "@/server/wishlist-admin";
import { countWords, fillWords } from "@/lib/admin-fill";

import { cardClass as card, type OrderCards } from "./order-cards";
import { readPictures, readStock } from "./order-reads";

/** What was bought and what it came to, with where each unit was taken from. */
export async function OrderItems({ facts }: { facts: OrderCards }) {
  const { store, order, words, w, locale, zone, money, when, awaitingEdit, bonus } = facts;
  const fulfilment = order.fulfilment;
  const bonusCurrency = order.currency;
  const [pictures, { stockByVariant, stockLocations }, fromWishlists] = await Promise.all([readPictures(store.id, order.id), readStock(store.id, order), listCartAdds(store.id, { orderId: order.id })]);
  // Round 6 (D620): an order waiting to be packed says so in a sentence, who paid what and when.
  const toPack = order.status === "paid" && order.ships && !order.copied && fulfilment.unitsToSend > 0 && fulfilment.state !== "partly_sent" && !awaitingEdit;
  return (
    <details open={!toPack || order.deliveryMethod !== "ship"} className={card}>
      <summary className="cursor-pointer text-body text-ink">
        {w.itemsFold} <span className="text-caption text-muted">{money(order.totalMinor)}</span>
      </summary>
    <section aria-labelledby="items" className="mt-4">
      <h2 id="items" className="mb-3 text-title text-ink">{w.items}</h2>
      <div className="overflow-x-auto">
        {/* On a phone the SKU goes under the product's name, so its quantity and total stay in view without scrolling sideways. */}
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="py-2 font-medium">{w.product}</th>
              <th scope="col" className="hidden py-2 font-medium sm:table-cell">{w.sku}</th>
              <th scope="col" className="py-2 text-right font-medium">{w.qty}</th>
              <th scope="col" className="py-2 text-right font-medium">{w.total}</th>
            </tr>
          </thead>
          <tbody>
            {order.lines.map((line) => (
              <tr key={line.id} className="border-b border-line">
                <td className="py-2 pr-3">
                  <span className="flex items-start gap-3">
                  <Thumb src={pictures.get(line.id) ?? null} title={line.title} size={44} />
                  <span className="min-w-0">
                  {line.title}
                  {line.sku && <span className="block font-mono text-xs text-muted sm:hidden">{line.sku}</span>}
                  {line.delivery === "digital" && line.variantId && <span className="block text-xs text-muted">{w.digital}</span>}
                  {line.custom && <span className="block text-xs text-muted">{w.customItem}</span>}
                  {!line.custom && line.listPriceMinor !== null && line.listPriceMinor !== line.unitPriceMinor && (
                    <span className="block text-xs text-muted">{fillWords(w.customPrice, { price: money(line.unitPriceMinor), list: money(line.listPriceMinor) })}</span>
                  )}
                  {line.booking && (
                    <span className="block text-xs">
                      {bookingWhen(line.booking, "en-GB", t("en"))}
                      {line.booking.status !== "confirmed" && ` · ${line.booking.status === "held" ? w.heldUntilPaid : w.notBooked}`}
                    </span>
                  )}
                  {line.backorder && (
                    <span className="block text-xs font-medium">
                      {line.backorder.until
                        ? fillWords(w.preordered, { units: line.backorder.units, qty: line.quantity, date: line.backorder.until })
                        : countWords(line.backorder.days, w.backordered, { units: line.backorder.units, qty: line.quantity })}
                    </span>
                  )}
                  {line.components.length > 0 && <span className="block text-xs text-muted">{fillWords(w.includes, { items: componentsText(line.components) })}</span>}
                  {takenFrom(line.variantId, stockByVariant, stockLocations) && <span className="block text-xs text-muted">{fillWords(w.takenFrom, { places: takenFrom(line.variantId, stockByVariant, stockLocations) })}</span>}
                  {line.restocked > 0 && <span className="block text-xs text-muted">{fillWords(w.restocked, { n: line.restocked })}</span>}
                  {fromWishlists
                    .filter((add) => line.variantId && add.variantId === line.variantId)
                    .slice(0, 1)
                    .map((add) => (
                      <span key={add.id} className="block text-xs text-muted">
                        {w.fromWishlist}{" "}
                        {add.wishlist.id ? (
                          <AdminLink href={`/admin/${store.slug}/wishlists/${add.wishlist.id}`} className="underline">
                            {add.wishlist.name}
                          </AdminLink>
                        ) : (
                          add.wishlist.name
                        )}
                      </span>
                    ))}
                  </span>
                  </span>
                </td>
                <td className="hidden py-2 font-mono text-xs sm:table-cell">{line.sku}</td>
                <td className="py-2 text-right">{line.quantity}</td>
                <td className="py-2 text-right">{money(line.unitPriceMinor * line.quantity)}{line.gift && <span className="block text-xs text-muted">{w.freeGift}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="mt-3 flex flex-col gap-1 text-sm">
        <div className="flex justify-between"><dt>{w.subtotal}</dt><dd>{money(order.subtotalMinor)}</dd></div>
        {order.ships && <div className="flex justify-between"><dt>{w.shipping}{order.delivery && <span className="text-muted"> ({order.delivery.label})</span>}</dt><dd>{money(order.shippingMinor)}</dd></div>}
        {order.discountMinor > 0 && (
          <div className="flex justify-between">
            <dt>
              {w.discount}
              {order.campaignDiscountMinor > 0 && order.campaignLabel && (
                <span className="text-xs text-muted">
                  {" "}
                  (<AdminLink href={`/admin/${store.slug}/discounts?tab=automatic`} className="underline">{order.campaignLabel}</AdminLink>, −{money(order.campaignDiscountMinor)})
                </span>
              )}
              {order.memberDiscountMinor > 0 && order.memberLabel && (
                <span className="text-xs text-muted">
                  {" "}
                  ({order.memberLabel}
                  {order.memberPercent ? ` ${percentText(order.memberPercent)} %` : ""}, −{money(order.memberDiscountMinor)})
                </span>
              )}
              {order.discountCode && (
                <>
                  {" "}
                  <AdminLink href={`/admin/${store.slug}/discounts`} className="font-mono text-xs underline">
                    {order.discountCode}
                  </AdminLink>
                </>
              )}
            </dt>
            <dd>−{money(order.discountMinor)}</dd>
          </div>
        )}
        {order.staffDiscountMinor > 0 && (
          <div className="flex justify-between">
            <dt>
              {order.staffDiscountLabel ?? w.discount} <span className="text-xs text-muted">{w.staffDiscount}</span>
            </dt>
            <dd>−{money(order.staffDiscountMinor)}</dd>
          </div>
        )}
        <ReferralDiscountRow minor={order.copied ? 0 : order.referralDiscountMinor} currency={order.currency} locale={locale} words={words.referral} />
        <BonusUsedRow bonus={bonus} currency={bonusCurrency} locale={locale} words={words.bonus} />
        <VatReliefRow kind={order.vatKind} reliefMinor={order.vatReliefMinor} money={money} words={words.vatTreatment} />
        <div className="flex justify-between font-medium"><dt>{w.total}</dt><dd>{money(order.totalMinor)}</dd></div>
        <div className="flex justify-between text-muted"><dt>{order.vatKind === "reverse_charge" ? w.vatReverse : w.vatIncluded}</dt><dd>{money(order.taxMinor)}</dd></div>
        {order.balanceMinor > 0 && (
          <div className="flex justify-between"><dt>{w.payAtAppointment}</dt><dd>{money(order.balanceMinor)}</dd></div>
        )}
        <BonusEarnedRow timeZone={zone} bonus={bonus} currency={bonusCurrency} locale={locale} words={words.bonus} />
        {order.company && (
          <div className="flex justify-between text-muted"><dt>{w.totalExVat}</dt><dd>{money(order.totalMinor - order.taxMinor)}</dd></div>
        )}
        {order.refundedMinor > 0 && (
          <>
            <div className="flex justify-between border-t border-line pt-1"><dt>{w.refunded}</dt><dd>−{money(order.refundedMinor)}</dd></div>
            <div className="flex justify-between font-medium"><dt>{w.kept}</dt><dd>{money(order.paidMinor - order.refundedMinor)}</dd></div>
          </>
        )}
      </dl>
      {order.paidOutside && (
        // Round 21 (D681): how it was paid in one line under the total; why Kaizena Flow took no money behind Why?.
        <details className="group mt-3 text-sm">
          <summary className="flex cursor-pointer list-none items-baseline justify-between gap-3 text-ink-2 [&::-webkit-details-marker]:hidden">
            <span>{fillWords(w.paidOutsideShort, { method: words.manualMethods[order.paidOutside.method].toLowerCase() })}</span>
            <span className="shrink-0 font-medium text-ink underline underline-offset-2">{w.why}</span>
          </summary>
          <p className="mt-2 rounded-md bg-sunken p-3">
            {fillWords(w.paidOutside, { method: words.manualMethods[order.paidOutside.method].toLowerCase(), when: when(order.paidOutside.recordedAt) })}
          </p>
        </details>
      )}
    </section>
    </details>
  );
}

/** Where a line's units were taken from, in words (the order's `sale` movements); empty when nothing is recorded (an older order, a download). */
function takenFrom(variantId: string | null, byVariant: Map<string, { taken: { locationId: string; quantity: number }[] }>, locations: { id: string; name: string; active: boolean }[]): string {
  const history = variantId ? byVariant.get(variantId) : undefined;
  return history ? takenFromWords(history.taken, locations) : "";
}
