import { FoldOnHash } from "@/components/admin/orders/order-folds";
import { FoldRow } from "@/components/admin/fold-row";
import { AdminLink } from "@/components/admin/ui/link";
import type { ReactNode } from "react";
import { CancelForm, NoteForm, RefundForm } from "@/components/admin/order-actions";
import { BonusRefundNote } from "@/components/admin/order-bonus";
import { OrderReturnsCard } from "@/components/admin/returns/order-returns-card";
import { putBackWords } from "@/lib/inventory-admin";
import { minorUnitDigits } from "@/lib/money";
import { marketPath, storeHref } from "@/lib/paths";
import { listEmails } from "@/server/email";
import { exchangeOrdersOfReturns } from "@/server/exchange-admin";
import { STORE_DELIVERED_WORDS } from "@/lib/admin-words/store-delivered";
import { mayRecordOutsidePayment } from "@/server/order-settings";
import { markDeliveredAction, registerWithdrawalAction } from "../../returns/actions";
import { todayIn } from "@/lib/work-dates";
import { countWords, fillWords } from "@/lib/admin-fill";
import { RETURNS_WORDS } from "@/lib/admin-words/returns";
import { SCREENS_WORDS } from "@/lib/admin-words/screens";

import { type OrderCards } from "./order-cards";
import { readReturns, readEditability, readNotifyOff, readStock } from "./order-reads";
import { EventLine } from "./order-event-line";

/** Refund and cancel, folded until they are asked for. */
export async function OrderRefund({ facts }: { facts: OrderCards }) {
  const { store, member, order, lang, words, w, locale, money, when, paid, toCharge, cancelledAfterPayment, cancellable, sentParcels, awaitingEdit, ids, bonus } = facts;
  const fulfilment = order.fulfilment;
  const bonusCurrency = order.currency;
  const [{ stockByVariant, stockLocations }, editability, notifyOff] = await Promise.all([readStock(store.id, order), readEditability(store.id, order.id), readNotifyOff(store.id, store.slug)]);
  // Money taken outside Kaizen is refunded by being recorded: the owner, or staff when the owner allows it.
  const outsideAllowed = order.paidOutside ? await mayRecordOutsidePayment(member) : true;
  const activeLocations = stockLocations.filter((l) => l.active);
  const restockable = order.lines
    .filter((l) => l.variantId && l.delivery === "physical" && l.restockable > 0)
    .map((l) => {
      const history = stockByVariant.get(l.variantId!);
      return { id: l.id, title: l.title, left: l.restockable, putBack: putBackWords(history?.taken ?? [], history?.returned ?? [], stockLocations, SCREENS_WORDS[lang].putBack) };
    });
  const digits = minorUnitDigits(order.currency);
  const typedAmount = (minor: number) => (minor / 10 ** digits).toFixed(digits).replace(".", ",");
  return (
    <>
      {(((paid || cancelledAfterPayment) && (order.refundableMinor > 0 || restockable.length > 0)) || (order.status === "paid" && sentParcels === 0) || toCharge) && (
        <FoldOnHash id="refund-cancel" action={w.openRow} summary={cancellable ? w.refundOrCancel : w.refundRow} hint={cancellable ? w.refundOrCancelHint : editability?.block === "sent" ? w.refundSentHint : w.refundHint}>
      {(paid || cancelledAfterPayment) && (order.refundableMinor > 0 || restockable.length > 0) && (
        <section aria-labelledby="refund" className="flex flex-col">
          <h2 id="refund" className="sr-only">{w.refund}</h2>
          <p className="mb-3 text-sm text-muted">
            {fillWords(w.paidSoFar, { amount: money(order.paidMinor) })}
            {order.refundedMinor > 0 && fillWords(w.refundedSoFar, { amount: money(order.refundedMinor) })}.{" "}
            {order.paidOutside ? w.refundOutside : w.refundStripe}
          </p>
          {awaitingEdit && (
            <p role="note" className="mb-3 rounded-md border border-line bg-sunken p-3 text-sm">
              {w.changeWaitsRefund}
            </p>
          )}
          <BonusRefundNote bonus={bonus} currency={bonusCurrency} locale={locale} refund={{ refundedMinor: order.refundedMinor, totalMinor: order.totalMinor }} words={words.bonus} />
          <RefundForm
            {...ids}
            refundable={typedAmount(order.refundableMinor)}
            refundableLabel={money(order.refundableMinor)}
            lines={restockable}
            locations={activeLocations.map((l) => ({ id: l.id, name: l.name }))}
            hasEmail={Boolean(order.email)}
            canRefund={order.canRefund && order.refundableMinor > 0}
            outside={order.paidOutside ? { allowed: outsideAllowed } : null}
            currency={order.currency}
            unitsToSend={order.status === "paid" ? fulfilment.unitsToSend : 0}
            notifyOff={notifyOff("order.refunded")}
          />
          {order.refunds.length > 0 && (
            <ul className="mt-4 flex flex-col gap-1 border-t border-line pt-3 text-sm">
              {order.refunds.map((r) => (
                <li key={r.id}>
                  {when(r.createdAt)}: {money(r.amountMinor)} · {r.reason}
                  {r.status !== "succeeded" && <span className="text-muted"> ({r.status})</span>}
                  {r.by && <span className="text-muted"> · {r.by}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {((order.status === "paid" && sentParcels === 0) || toCharge) && (
        <section aria-labelledby="cancel" className="flex flex-col border-t border-line pt-5">
          <h2 id="cancel" className="mb-1 text-body-strong text-ink">{w.cancelTitle}</h2>
          {order.subscriptionId && (
            <p className="mb-2 text-sm text-muted">{w.cancelSubscription}</p>
          )}
          <CancelForm {...ids} amountLabel={money(order.refundableMinor)} hasEmail={Boolean(order.email)} unpaid={toCharge} outside={Boolean(order.paidOutside)} notifyOff={notifyOff("order.cancelled")} />
        </section>
      )}
        </FoldOnHash>
      )}
    </>
  );
}

/** The withdrawals and returns made on it, and where it stands in the 14 days (D153). */
export async function OrderReturns({ facts }: { facts: OrderCards }) {
  const { store, order, lang, w } = facts;
  const fulfilment = order.fulfilment;
  const returns = await readReturns(store.id, order.id);
  // The orders this order's returns were exchanged for (D239): "Exchanged: order {M}" on the Returns card.
  const exchangedFor = returns ? await exchangeOrdersOfReturns(store.id, returns.returns.map((r) => r.id)) : {};
  return (
    <>
      {returns && !order.copied && (
        <FoldRow title={w.returnsFold} sub={w.returnsSub} action={w.openRow}>
          <div>
        <OrderReturnsCard
          words={RETURNS_WORDS[lang]}
          base={`/admin/${store.slug}`}
          overview={returns}
          withdrawalPage={storeHref(store.slug, marketPath(store.slug, order.marketCode, "/withdraw"))}
          timeZone={store.timeZone}
          today={todayIn(store.timeZone)}
          partlySent={fulfilment.state === "partly_sent"}
          exchanges={exchangedFor}
          actions={{
            markDelivered: markDeliveredAction.bind(null, store.slug, order.id),
            registerWithdrawal: registerWithdrawalAction.bind(null, store.slug, order.id),
          }}
        />
          </div>
        </FoldRow>
      )}
    </>
  );
}

/** Notes and history folded (round 6, D620); a row since round 21. */
export async function OrderHistory({ facts }: { facts: OrderCards }) {
  const { store, order, lang, words, w, money, when, ids, events } = facts;
  const [emails, locations] = await Promise.all([listEmails({ storeId: store.id, orderId: order.id }), readStock(store.id, order)]);
  const locationNames: Record<string, string> = Object.fromEntries(locations.stockLocations.map((l) => [l.id, l.name]));
  // History: the order's events and its emails, newest first.
  const history: { at: string; node: ReactNode }[] = [
    ...events.map((event) => ({ at: event.createdAt, node: <EventLine event={event} money={money} currency={order.currency} base={`/admin/${store.slug}`} locationNames={locationNames} words={words} more={STORE_DELIVERED_WORDS[lang].events} /> })),
    ...emails.map((email) => ({
      at: email.createdAt,
      node: (
        <>
          {w.email}{" "}
          <AdminLink href={`/admin/${store.slug}/emails/${email.id}`} className="underline">
            {email.subject}
          </AdminLink>
          {email.status !== "sent" && (
            <span className="text-muted"> ({email.status === "logged" ? w.notSentNoEmail : email.status})</span>
          )}
        </>
      ),
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <FoldRow title={w.notesAndHistory} sub={countWords(history.length, w.eventCount)} action={w.openRow}>
      <section aria-labelledby="history">
      <h2 id="history" className="mb-3 text-title text-ink">{w.history}</h2>
      {order.status !== "pending_payment" && (
        <div className="mb-4">
          <NoteForm {...ids} />
        </div>
      )}
      <ol className="flex flex-col gap-2 text-sm">
        {history.map((item, index) => (
          <li key={index} className="flex flex-col sm:flex-row sm:gap-3">
            <time dateTime={item.at} className="shrink-0 text-muted sm:w-40">{when(item.at)}</time>
            <span className="min-w-0">{item.node}</span>
          </li>
        ))}
      </ol>
      </section>
    </FoldRow>
  );
}
