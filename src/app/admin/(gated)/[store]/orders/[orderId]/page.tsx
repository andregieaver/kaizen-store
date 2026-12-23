import type { Metadata } from "next";
import { DotChip } from "@/components/admin/home/home-parts";
import { MoreMenu } from "@/components/admin/orders/order-folds";
import { AdminLink } from "@/components/admin/ui/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { ResendButton } from "@/components/admin/order-actions";
import { requireShopOrAfterSale } from "@/components/admin/after-sale-gate";
import { GiftCard } from "@/components/admin/orders/gift-card";
import { ArchiveButton } from "@/components/admin/orders/order-ops";
import { OrderTermsCard } from "@/components/admin/order-terms-card";
import { OrderPrivacyBanner } from "@/components/admin/privacy/order-banner";
import { StaffFieldsSection } from "@/components/admin/staff-fields-section";
import { whenWords } from "@/lib/home";
import { formatMoney } from "@/lib/money";
import { archiveBlock } from "@/lib/order-archive";
import { db } from "@/db/client";
import { memberCan, requirePermission } from "@/server/permissions";
import { orderHold } from "@/server/order-hold";
import { HoldPanel } from "@/components/admin/orders/hold-panel";
import { customerSummary } from "@/server/customer-admin";
import { getOrderAdmin } from "@/server/order-admin";
import { orderPrivacy } from "@/server/privacy-pages";
import { deliveryOfOrder } from "@/server/standing-orders";
import { getOrderEvents } from "@/server/orders";
import { archiveFactsFor } from "@/server/order-archive";
import { saveOrderFieldsAction } from "../actions";
import { archiveOrderAction, unarchiveOrderAction } from "../ops-actions";
import { holdOrderAction, releaseHoldAction } from "../hold-actions";
import { PageHeader } from "@/components/admin/ui";
import { AdminTextScope } from "@/components/admin/admin-text";
import { countWords, fillWords } from "@/lib/admin-fill";
import { areaTexts } from "@/lib/admin-area";
import { BUILDER_TEXT_WORDS } from "@/lib/admin-words/builder-text";
import { COMMON_WORDS } from "@/lib/admin-words/common";
import { DRAFTS_WORDS } from "@/lib/admin-words/drafts";
import { HOME_WORDS } from "@/lib/admin-words/home";
import { ORDER_WORDS } from "@/lib/admin-words/order";
import { PRIVACY_WORDS } from "@/lib/admin-words/privacy";

import { OrderCapture, OrderChanges, OrderOwed, OrderReferral, OrderVat } from "./order-changes";
import { blockClass, orderCards } from "./order-cards";
import { OrderCustomer } from "./order-customer";
import { OrderDocuments } from "./order-documents";
import { OrderItems } from "./order-items";
import { OrderPath } from "./order-path";
import { OrderHistory, OrderRefund, OrderReturns } from "./order-rows";
import { OrderHandover, OrderSending } from "./order-sending";
import { OrderDownloads, OrderPayment, OrderProfit, OrderTags, OrderTasks } from "./order-side";

export const metadata: Metadata = { title: "Order" };

/**
 * Everything about one order and everything staff do with it (D27): what
 * was bought and paid, sending with tracking, refunds and restocking,
 * cancelling, the customer's details, notes, and the full history,
 * including every email the customer got.
 *
 * The page reads the order and what its heading says; every card below reads its own data and comes when it is ready (code review FS10).
 */
export default async function OrderPage({ params }: PageProps<"/admin/[store]/orders/[orderId]">) {
  const { store: slug, orderId } = await params;
  const member = await requirePermission(slug, "orders:read");
  // While the online shop is off (D178 step 5), what was sold stays reachable as long as an order can still be withdrawn from or returned.
  const shopOff = await requireShopOrAfterSale(member);
  if (shopOff) return shopOff;
  if (!z.uuid().safeParse(orderId).success) notFound();
  const { store } = member;
  const [order, events, customer, weekly, privacy, archiveFacts, hold] = await Promise.all([
    getOrderAdmin(store.id, orderId),
    getOrderEvents(store.id, orderId),
    customerSummary(store.id, orderId),
    deliveryOfOrder(store.id, orderId),
    // Whether its personal data was restricted or made anonymous (D162).
    orderPrivacy(store.id, orderId),
    // What stops it being archived, in words (D173).
    archiveFactsFor(db(), store.id, [orderId]),
    orderHold(store.id, orderId),
  ]);
  if (!order) notFound();
  const facts = orderCards({ member, order, customer, weekly, events });
  const { lang, words, w, adminLocale, locale, zone, when, canWrite, paid, toCharge, cancelledAfterPayment, refundable, sentParcels, awaitingEdit, owedUnits, ids, address } = facts;
  const statuses = COMMON_WORDS[lang].orderStatus;
  const fulfilment = order.fulfilment;
  const archiveFacts1 = archiveFacts.get(orderId);
  const archiveBlocked = order.archivedAt || !archiveFacts1 ? null : archiveBlock(archiveFacts1);
  const sentState = fulfilment.state === "sent" || fulfilment.state === "closed";
  // Round 6 (D620): an order waiting to be packed says so in a sentence, who paid what and when.
  const toPack = order.status === "paid" && order.ships && !order.copied && fulfilment.unitsToSend > 0 && fulfilment.state !== "partly_sent" && !awaitingEdit;
  const stateChips = (
    <>
      {order.status === "cancelled" ? (
        <DotChip tone="neutral">{w.chipCancelled}</DotChip>
      ) : (
        paid && <DotChip tone="positive">{w.chipPaid}</DotChip>
      )}
      {paid && order.ships && !order.copied && (sentState ? <DotChip tone="positive">{w.chipSent}</DotChip> : <DotChip tone="warning">{fulfilment.state === "partly_sent" ? w.path.partly : w.chipToSend}</DotChip>)}
    </>
  );
  // An order that is sent, or handed over, once it is paid: its card is the next step, so its place is kept while it reads.
  const toSend = order.ships && (paid || toCharge || order.status === "authorized");

  return (
    <AdminTextScope texts={areaTexts(lang, { order: ORDER_WORDS, drafts: DRAFTS_WORDS, privacy: PRIVACY_WORDS, builderText: BUILDER_TEXT_WORDS })}>
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeader
          back={{ href: `/admin/${store.slug}/orders`, label: w.back }}
          status={stateChips}
          title={<>{fillWords(w.title, { number: order.number })}</>}
          description={<>{toPack ? (<><span className="text-ink">{fillWords(w.paidFor, { name: customer?.name || address.name || w.theCustomer, amount: formatMoney(order.totalMinor, order.currency, locale, { decimals: "hide_whole" }), when: whenWords(order.placedAt, new Date(), store.timeZone, HOME_WORDS[lang].today.when), items: countWords(order.lines.reduce((n, l) => n + l.quantity, 0), w.unitCount) })}</span>{w.packToday}</>) : (<>{cancelledAfterPayment ? w.cancelledRefunded : toCharge ? w.toCharge : order.awaitingBank ? w.awaitingBank : statuses[order.status]}{fulfilment.state === "partly_sent" && countWords(fulfilment.unitsToSend, w.partlySent)}{awaitingEdit && w.changeAwaiting}{order.edits.some((e) => e.status === "applied") && w.edited}{fillWords(w.placed, { when: when(order.placedAt), market: order.marketCode })}</>)}{order.archivedAt && w.archived}{order.copied && w.copied}{order.auction ? (<>{" · "}<AdminLink href={`/admin/${store.slug}/orders/auctions`} className="underline">{w.auction}</AdminLink></>) : order.source === "draft" && (<>{" · "}{w.staffMade}{order.draft?.number && (<>{w.fromDraft}<AdminLink href={`/admin/${store.slug}/orders/drafts/${order.draft.id}`} className="underline">{order.draft.number}</AdminLink></>)}{order.madeBy?.email && fillWords(w.by, { email: order.madeBy.email })}</>)}{order.exchange && (<>{" · "}{w.exchangeFor}{" "}<AdminLink href={`/admin/${store.slug}/returns/${order.exchange.returnId}`} className="underline">{order.exchange.returnNumber}</AdminLink>{w.ofOrder}<AdminLink href={`/admin/${store.slug}/orders/${order.exchange.originalOrderId}`} className="underline">#{order.exchange.originalOrderNumber}</AdminLink></>)}{order.replaces && (<>{" · "}{w.replacementFor}<AdminLink href={`/admin/${store.slug}/orders/${order.replaces.id}`} className="underline">#{order.replaces.number}</AdminLink></>)}{order.replacedBy && (<>{" · "}{w.replacedBy}<AdminLink href={`/admin/${store.slug}/orders/${order.replacedBy.id}`} className="underline">#{order.replacedBy.number}</AdminLink></>)}{order.subscriptionId && (<>{" · "}<AdminLink href={`/admin/${store.slug}/subscriptions/${order.subscriptionId}`} className="underline">{w.partOfSubscription}</AdminLink></>)}</>}
        />
        {(paid || canWrite || memberCan(member, "owner")) && (
          <div className="flex flex-wrap items-start gap-2">
            {paid && order.ships && !order.copied && (
              <AdminLink
                href={`/admin/${store.slug}/orders/${order.id}/packing-slip`}
                target="_blank"
                className="inline-flex h-11 items-center rounded-pill border border-edge bg-card px-4 text-body text-ink hover:bg-sunken"
              >
                {order.gift ? w.printGiftSlip : w.packingSlip}
              </AdminLink>
            )}
            <MoreMenu label={w.more}>
              {((paid || cancelledAfterPayment) && refundable) || (order.status === "paid" && sentParcels === 0) || toCharge ? (
                <a href="#refund-cancel" className="inline-flex min-h-10 items-center rounded-pill border border-edge px-4 text-sm hover:bg-sunken">
                  {w.refundOrCancel}
                </a>
              ) : null}
            {canWrite && (
              <ArchiveButton
                archived={Boolean(order.archivedAt)}
                blocked={archiveBlocked ? words.archiveReasons[archiveBlocked] : null}
                archive={archiveOrderAction.bind(null, store.slug, order.id)}
                unarchive={unarchiveOrderAction.bind(null, store.slug, order.id)}
              />
            )}
            {/* The order file of this one order (D165): the owner's, because it can hold the buyer's personal data. */}
            {memberCan(member, "owner") && (
              <AdminLink
                href={`/admin/${store.slug}/orders/export?numbers=${encodeURIComponent(order.number)}`}
                className="inline-flex min-h-10 items-center rounded-pill border border-edge px-4 text-sm"
              >
                {w.exportOrder}
              </AdminLink>
            )}

            {paid && order.email && <ResendButton {...ids} />}
            {/* Holding is rare (round 6, D620): it lives in this menu until an order is held, then it says so at the top. */}
            {!order.copied && !hold && (
              <HoldPanel
                hold={null}
                base={`/admin/${store.slug}`}
                when={when}
                words={words.hold}
                release={null}
                holdAction={canWrite && order.status === "paid" && order.ships ? holdOrderAction.bind(null, store.slug, order.id) : null}
              />
            )}
            </MoreMenu>
          </div>
        )}
      </div>
      <OrderPrivacyBanner privacy={privacy} />
      <Suspense fallback={order.ships && order.deliveryMethod === "ship" && !order.copied && order.status !== "cancelled" ? <div aria-hidden className={`${blockClass} h-20`} /> : null}>
        <OrderPath facts={facts} />
      </Suspense>
      {/* A fulfilment hold (D238): set by a rule or a person; nothing is sent or handed over until it is released. */}
      {!order.copied && hold && (
        <HoldPanel
          hold={hold}
          base={`/admin/${store.slug}`}
          when={when}
          words={words.hold}
          release={canWrite && hold ? releaseHoldAction.bind(null, store.slug, order.id) : null}
          holdAction={null}
        />
      )}
      {owedUnits > 0 && (
        <p role="status" className="rounded-md border border-line bg-sunken p-3 text-sm">
          <span className="font-medium">{w.waitingForStock}</span> {countWords(owedUnits, w.owedText)}{" "}
          <AdminLink href={`/admin/${store.slug}/inventory`} className="underline underline-offset-2">
            {w.inventoryPage}
          </AdminLink>
          .
        </p>
      )}
      {events.some((e) => e.type === "stock.short") && (
        <p role="alert" className="rounded-md border border-danger-text bg-card p-3 text-sm">
          {w.stockShort}
        </p>
      )}

      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Suspense fallback={toSend ? <div aria-hidden className={`${blockClass} h-64`} /> : null}>
            {order.deliveryMethod === "ship" ? <OrderSending facts={facts} /> : <OrderHandover facts={facts} />}
          </Suspense>
          {/* While the parcel is packed above, the items and totals are folded (round 6, D620): the items are shown once. */}
          <Suspense fallback={<div aria-hidden className={`${blockClass} ${toPack && order.deliveryMethod === "ship" ? "h-16" : "h-64"}`} />}>
            <OrderItems facts={facts} />
          </Suspense>
          <Suspense fallback={null}>
            <OrderChanges facts={facts} />
            {!order.copied && <OrderVat facts={facts} />}
            <OrderCapture facts={facts} />
            {!order.copied && <OrderReferral facts={facts} />}
            <OrderOwed facts={facts} />
          </Suspense>
          {/* Round 21 (D681): what is not the next step, as one card of rows that open in place (as the return page, round 18). */}
          <Suspense fallback={<div aria-hidden className={`${blockClass} h-44`} />}>
            <section aria-label={w.rowsLabel} className="rounded-lg border border-line bg-card px-5">
              <ul className="divide-y divide-line">
                <OrderRefund facts={facts} />
                {!order.copied && <OrderReturns facts={facts} />}
                <OrderHistory facts={facts} />
              </ul>
            </section>
          </Suspense>
          <Suspense fallback={<div aria-hidden className={`${blockClass} h-32`} />}>
            <OrderDocuments facts={facts} />
          </Suspense>

          {/* What the shopper was shown about the terms when they ordered (wave 1, 1e): the record, and each text as it was. */}
          <Suspense fallback={null}>
            <OrderTermsCard store={store} orderId={orderId} zone={zone} locale={adminLocale} words={words.terms} />
          </Suspense>

          <Suspense fallback={null}>
            <StaffFieldsSection store={store} entity="order" id={orderId} save={saveOrderFieldsAction.bind(null, store.slug, orderId)} />
          </Suspense>
        </div>

        <div className="flex flex-col gap-6">
          <Suspense fallback={<div aria-hidden className={`${blockClass} h-48`} />}>
            <OrderCustomer facts={facts} />
          </Suspense>
          <Suspense fallback={null}>
            <OrderPayment facts={facts} />
            <OrderProfit facts={facts} />
            <OrderTasks facts={facts} />
            <OrderTags facts={facts} />
            {order.gift && <GiftCard gift={order.gift} slipHref={paid && order.ships && !order.copied ? `/admin/${store.slug}/orders/${order.id}/packing-slip` : null} words={words.gift} />}
            <OrderDownloads facts={facts} />
          </Suspense>
        </div>
      </div>
    </div>
    </AdminTextScope>
  );
}
