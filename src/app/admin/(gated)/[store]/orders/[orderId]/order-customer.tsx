import { AdminLink } from "@/components/admin/ui/link";
import { ContactForm } from "@/components/admin/order-actions";
import { answerText } from "@/lib/checkout-rules";
import { pickupPointLine } from "@/lib/delivery-options";
import { formatWindow } from "@/lib/porterbuddy";
import { storeCustomerBar } from "@/components/admin/customer-bar";
import { memberCan } from "@/server/permissions";
import { dealOfThing } from "@/server/deals";
import type { Address } from "@/server/orders";
import { fillWords } from "@/lib/admin-fill";
import { dealsOn } from "@/lib/extensions";
import { CUSTOMERS_WORDS } from "@/lib/admin-words/customers";
import { DEALS_WORDS } from "@/lib/admin-words/deals";

import { cardClass as card, type OrderCards } from "./order-cards";

/** Who bought it and where it goes. */
export async function OrderCustomer({ facts }: { facts: OrderCards }) {
  const { store, member, order, lang, w, adminLocale, locale, ids, address, customer } = facts;
  // The deal the order is linked to (ecosystem plan E1.3): only while Deals are on, for people who may read customers.
  const deal = dealsOn(store) && memberCan(member, "customers:read") ? await dealOfThing(store.id, "order", order.id) : null;
  return (
    <section aria-labelledby="customer" className={`${card} text-sm`}>
      <h2 id="customer" className="mb-2 text-title text-ink">
        {customer ? (
          <AdminLink href={`/admin/${store.slug}/customers/${customer.key}`} className="underline">
            {customer.name || w.customer}
          </AdminLink>
        ) : (
          w.customer
        )}
      </h2>
      {/* The customer's facts here once (round 6, D620): the bar at the top is gone. */}
      {customer && <p className="mb-1 text-muted">{storeCustomerBar(store.slug, customer, locale, CUSTOMERS_WORDS[lang].bar).facts.join(" · ")}</p>}
      {order.email ? (
        <a href={`mailto:${order.email}`} className="break-all underline">{order.email}</a>
      ) : (
        <p className="text-muted">{w.notKnownYet}</p>
      )}
      {(address.phone || order.billingAddress.phone) && <p>{address.phone || order.billingAddress.phone}</p>}
      {order.company && (
        <p className="mt-2">
          {order.company.name}
          <span className="block text-muted">{fillWords(w.organisationNumber, { number: order.company.number })}</span>
        </p>
      )}
      {deal && (
        <p className="mt-2" data-order-deal>
          {fillWords(w.fromDeal, { status: DEALS_WORDS[lang].statuses[deal.status] })}{" "}
          <AdminLink href={`/admin/${store.slug}/deals/${deal.id}`} className="underline">
            {deal.title}
          </AdminLink>
        </p>
      )}
      {order.companyPurchase.location && <p className="mt-1">{fillWords(w.forLocation, { location: order.companyPurchase.location })}</p>}
      {order.companyPurchase.poNumber && <p className="mt-1">{fillWords(w.poNumber, { po: order.companyPurchase.poNumber })}</p>}
      {order.checkoutAnswers.length > 0 && (
        // The store's own questions at checkout (D357): what the buyer answered, as placed.
        <>
          <h3 className="mt-3 mb-1 text-body-strong text-ink">{w.checkoutAnswers}</h3>
          <dl className="flex flex-col gap-1" data-checkout-answers>
            {order.checkoutAnswers.map((a) => (
              <div key={a.fieldId}>
                <dt className="text-muted">{a.label}</dt>
                <dd className="whitespace-pre-line">{answerText(a, w.answerYes, w.answerNo)}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {order.companyPurchase.approval && order.status === "pending_payment" && (
        <p className="mt-1 text-warning-text">{w.approval[order.companyPurchase.approval]}</p>
      )}
      {order.ships && order.deliveryMethod === "pickup" && (
        <>
          <h3 className="mt-3 mb-1 text-body-strong text-ink">{w.collectsAt}</h3>
          <p>{order.deliveryKept?.kind === "pickup" ? order.deliveryKept.name : w.oneOfYourPlaces}</p>
        </>
      )}
      {order.ships && order.deliveryMethod !== "pickup" && (
        <>
          <h3 className="mt-3 mb-1 text-body-strong text-ink">{order.deliveryMethod === "local" ? w.deliverTo : w.shipTo}</h3>
          <AddressBlock address={address} unknown={w.notKnownYet} />
          {(order.deliveryKept?.kind === "method" || order.deliveryKept?.kind === "flat") && (
            <p className="mt-2">
              <span className="text-muted">{w.chosenDelivery}</span> {order.deliveryKept.label}
              {order.deliveryKept.kind === "method" && order.deliveryKept.zone && <span className="text-muted"> ({order.deliveryKept.zone.name})</span>}
            </p>
          )}
          {order.deliveryMismatchAt && order.deliveryKept?.kind !== "carrier" && (
            <p role="note" className="mt-2 rounded-md bg-warning-soft px-3 py-2 text-warning-text">
              {fillWords(w.mismatchKept, { priced: order.deliveryKept && "postalCode" in order.deliveryKept && order.deliveryKept.postalCode ? order.deliveryKept.postalCode : w.anotherCode, address: address.postalCode || w.another })}
            </p>
          )}
          {order.delivery && (
            <p className="mt-2">
              <span className="text-muted">{w.chosenDelivery}</span> {order.delivery.label}
              {order.delivery.pickupPoint && <span className="block">{fillWords(w.pickupAt, { point: pickupPointLine(order.delivery.pickupPoint) })}</span>}
              {order.delivery.window && <span className="block">{fillWords(w.windowLine, { window: formatWindow(order.delivery.window, adminLocale, store.timeZone) })}</span>}
              {address.postalCode && order.delivery.postalCode && address.postalCode.replace(/\s/g, "") !== order.delivery.postalCode && (
                <span role="note" className="mt-1 block rounded-md bg-warning-soft px-3 py-2 text-warning-text">
                  {fillWords(w.mismatchQuote, { quoted: order.delivery.postalCode, address: address.postalCode })}
                </span>
              )}
            </p>
          )}
        </>
      )}
      {order.status !== "pending_payment" && (
        <details className="mt-3">
          <summary className="cursor-pointer underline">{w.changeContact}</summary>
          <div className="mt-3">
            <ContactForm
              {...ids}
              values={{
                email: order.email,
                name: address.name ?? "",
                line1: address.line1 ?? "",
                line2: address.line2 ?? "",
                postalCode: address.postalCode ?? "",
                city: address.city ?? "",
                phone: address.phone ?? "",
              }}
            />
          </div>
        </details>
      )}
    </section>
  );
}

function AddressBlock({ address, unknown }: { address: Address; unknown: string }) {
  const parts = [address.name, address.line1, address.line2, `${address.postalCode ?? ""} ${address.city ?? ""}`.trim(), address.country];
  const lines = parts.filter((p): p is string => Boolean(p && p.trim()));
  if (lines.length === 0) return <p className="text-muted">{unknown}</p>;
  return (
    <address className="not-italic">
      {lines.map((line) => (
        <span key={line} className="block">{line}</span>
      ))}
    </address>
  );
}
