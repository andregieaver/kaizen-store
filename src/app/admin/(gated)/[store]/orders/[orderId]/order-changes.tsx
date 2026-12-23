import { BalanceForm, TermsPaidForm } from "@/components/admin/order-actions";
import { OrderAttributionCard } from "@/components/admin/order-affiliate";
import { OrderEditCard } from "@/components/admin/orders/order-edit-card";
import { VatTreatmentPanel } from "@/components/admin/vat-treatment-panel";
import { formatMoney, minorUnitDigits } from "@/lib/money";
import { amountText } from "@/lib/field-money";
import { dueWords } from "@/lib/payment-facts";
import { CaptureCard } from "@/components/admin/orders/capture-card";
import { captureOrderAction, releaseCardAction } from "../capture-actions";
import { orderAttribution } from "@/server/affiliates";
import { dayWords } from "@/lib/payment-terms";
import { getOrderTreatment } from "@/server/orders";
import { mayRecordOutsidePayment } from "@/server/order-settings";
import { cancelOrderEditAction, recordWaitingEditPaidOutsideAction, resendOrderEditAction } from "./edit/actions";
import { todayIn } from "@/lib/work-dates";
import { fillWords } from "@/lib/admin-fill";
import { DRAFTS_WORDS } from "@/lib/admin-words/drafts";

import { cardClass as card, type OrderCards } from "./order-cards";
import { readHeld, readEditability } from "./order-reads";

/** Why an order cannot be changed that the page already shows (sent, copied, unpaid, a return): no card is drawn only to say so (round 21). */
const SELF_EVIDENT_BLOCKS = new Set(["sent", "copied", "not_paid", "return", "unsent_closed"]);

/** The changes made to its items, and the way to make one (D174). A card that only says the items cannot change goes (round 21): the Refund row says it instead. */
export async function OrderChanges({ facts }: { facts: OrderCards }) {
  const { store, member, order, lang, money, when, canWrite, awaitingEdit } = facts;
  const editability = await readEditability(store.id, order.id);
  // Recording money taken outside Kaizen for a change (D174, D173's rule): the owner, or staff when the owner allows it.
  const mayRecordOutside = canWrite ? await mayRecordOutsidePayment(member) : false;
  return (
    <>
      {editability && !(editability.block && SELF_EVIDENT_BLOCKS.has(editability.block) && order.edits.length === 0) && (
        <OrderEditCard
          editHref={`/admin/${store.slug}/orders/${order.id}/edit`}
          words={DRAFTS_WORDS[lang]}
          canWrite={canWrite}
          blockText={editability.text}
          edits={order.edits}
          money={money}
          when={when}
          hasEmail={Boolean(order.email)}
          mayRecordOutside={mayRecordOutside}
          awaitingActions={
            canWrite && awaitingEdit
              ? {
                  resend: resendOrderEditAction.bind(null, store.slug, awaitingEdit.id),
                  cancel: cancelOrderEditAction.bind(null, store.slug, awaitingEdit.id),
                  paidOutside: recordWaitingEditPaidOutsideAction.bind(null, store.slug, awaitingEdit.id),
                }
              : null
          }
        />
      )}
    </>
  );
}

/** How VAT was charged and why (D157): staff see the whole of it, VIES's name and address included. */
export async function OrderVat({ facts }: { facts: OrderCards }) {
  const { store, order, words, locale, zone } = facts;
  const treatment = await getOrderTreatment(store.id, order.id);
  return (
    <VatTreatmentPanel
      timeZone={zone}
      treatment={treatment}
      kind={order.vatKind}
      reliefMinor={order.vatReliefMinor}
      shippingReliefMinor={order.shippingReliefMinor}
      currency={order.currency}
      locale={locale}
      typedCompany={order.company?.name ?? null}
      words={words.vatTreatment}
    />
  );
}

/** A card held to be charged later (D289): what is held and until when. */
export async function OrderCapture({ facts }: { facts: OrderCards }) {
  const { store, order, locale, canWrite } = facts;
  const held = await readHeld(store.id, order.id);
  const digits = minorUnitDigits(order.currency);
  const typedAmount = (minor: number) => (minor / 10 ** digits).toFixed(digits).replace(".", ",");
  return (
    <>
      {held && (
        <CaptureCard
          heldLabel={formatMoney(held.amountMinor, held.currency, locale)}
          heldTyped={typedAmount(held.amountMinor)}
          currency={held.currency}
          deadline={dueWords(new Date(held.captureBefore), store.timeZone)}
          whenSent={held.mode === "when_sent" && order.ships}
          hasEmail={Boolean(order.email)}
          capture={canWrite ? captureOrderAction.bind(null, store.slug, order.id) : null}
          release={canWrite ? releaseCardAction.bind(null, store.slug, order.id) : null}
        />
      )}
    </>
  );
}

/** Whose friend it is, when a referral link led to it (D131). */
export async function OrderReferral({ facts }: { facts: OrderCards }) {
  const { store, order, words, locale } = facts;
  const attribution = await orderAttribution(store.id, order.id);
  return (
    <OrderAttributionCard attribution={attribution} storeSlug={store.slug} locale={locale} words={words.referral} />
  );
}

/** What is still owed: on payment terms (D293), or at the appointment. */
export async function OrderOwed({ facts }: { facts: OrderCards }) {
  const { store, member, order, words, w, adminLocale, money, when, canWrite, ids } = facts;
  // Recording money taken outside Kaizen for a change (D174, D173's rule): the owner, or staff when the owner allows it.
  const mayRecordOutside = canWrite ? await mayRecordOutsidePayment(member) : false;
  return (
    <>
      {order.paymentTerms && (
        // Bought on payment terms (D293): what is owed and by when; money that arrived outside Kaizena Flow is recorded here.
        <section aria-labelledby="payment-terms" className={card} data-payment-terms={order.paymentTerms.state}>
          <h2 id="payment-terms" className="mb-1 text-title text-ink">
            {fillWords(w.termsTitle, { terms: words.termsLengths[order.paymentTerms.terms] })}
          </h2>
          <p className="mb-3 text-sm text-muted">
            {order.paymentTerms.state === "paid"
              ? fillWords(w.termsPaid, { when: when(order.paymentTerms.paidAt!) })
              : order.paymentTerms.state === "cancelled"
                ? w.termsCancelled
                : fillWords(w.termsDue, { state: words.termsStates[order.paymentTerms.state], amount: money(order.balanceMinor), day: dayWords(order.paymentTerms.dueOn, adminLocale) })}
          </p>
          {order.balanceMinor > 0 && order.paymentTerms.state !== "cancelled" && !order.paymentTerms.paidAt && mayRecordOutside && (
            <TermsPaidForm {...ids} balance={amountText(order.balanceMinor, order.currency)} currency={order.currency} today={todayIn(store.timeZone)} />
          )}
        </section>
      )}
      {order.balanceMinor > 0 && order.status !== "cancelled" && !order.paymentTerms && (
        <section aria-labelledby="balance" className={card}>
          <h2 id="balance" className="mb-1 text-title text-ink">{w.payAtAppointment}</h2>
          <p className="mb-3 text-sm text-muted">{fillWords(w.balanceText, { amount: money(order.balanceMinor) })}</p>
          <BalanceForm {...ids} amountLabel={money(order.balanceMinor)} />
        </section>
      )}
    </>
  );
}
