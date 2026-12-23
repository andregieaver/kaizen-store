import { SendParcelForm } from "@/components/admin/orders/send-parcel";
import { ShipmentList } from "@/components/admin/orders/shipment-list";
import { LocalDeliveryPanel, PickupPanel } from "@/components/admin/orders/handover-panel";
import { BringBooking } from "@/components/admin/bring-booking";
import { ChosenDeliveryBooking } from "@/components/admin/chosen-delivery-booking";
import { helthjemBookAction } from "../helthjem-actions";
import { porterbuddyBookAction } from "../porterbuddy-actions";
import { carrierDeliveryBookAction } from "../carrier-delivery-actions";
import { pickupPointLine } from "@/lib/delivery-options";
import { formatWindow } from "@/lib/porterbuddy";
import { formatDeliveryDate } from "@/lib/standing-orders";
import { estimateWeightGrams } from "@/server/bring-shipping";
import { trackedCarrier } from "@/server/carrier-tracking";
import { parcelTrackingFor } from "@/server/shipment-tracking";
import { ParcelStatus } from "@/components/admin/orders/parcel-status";
import { CARRIERS, liveShipments } from "@/server/order-admin";
import { getCarrier, listCarriers } from "@/server/shipping-carriers";
import { DELIVERY_BOOKING_CARRIERS, STAFF_CHOSEN, staffServices } from "@/server/carrier-delivery-booking";
import { carrierInfo } from "@/lib/shipping-carriers";
import { collectionHours } from "@/lib/carrier-collection";
import { resendShippedAction, sendOrderAction, undoShipmentAction } from "../actions";
import { checkParcelNowAction } from "../hold-actions";
import { markDeliveredAction } from "../../returns/actions";
import { collectedAction, outForDeliveryAction, readyForPickupAction } from "../handover-actions";
import { todayIn } from "@/lib/work-dates";
import { fillWords } from "@/lib/admin-fill";

import { cardClass as card, type OrderCards } from "./order-cards";
import { readReturns, readReceipt, readHeld, readPictures, readNotifyOff } from "./order-reads";

/** Collected at the store's place, or delivered by its own driver (D237): handed over, never sent as a parcel here. */
export async function OrderHandover({ facts }: { facts: OrderCards }) {
  const { store, order, words, w, when, canWrite, paid, awaitingEdit, owedUnits, address } = facts;
  const fulfilment = order.fulfilment;
  const [returns, held] = await Promise.all([readReturns(store.id, order.id), readHeld(store.id, order.id)]);
  // A card held to be charged when the order is sent (D289): it is sent (or handed over) as a paid one is, and the first parcel captures it.
  const sendable = paid || held?.mode === "when_sent";
  return (
    <>
      {sendable && order.ships && order.deliveryMethod !== "ship" && (
        <section aria-labelledby="handover" className={card}>
          <h2 id="handover" className="mb-3 text-title text-ink">{order.deliveryMethod === "pickup" ? w.pickup : w.localDelivery}</h2>
          {order.shipments.length > 0 && (
            <ShipmentList
              shipments={order.shipments}
              base={`/admin/${store.slug}/orders/${order.id}`}
              when={when}
              emailAgain={null}
              words={words.parcels}
              undo={canWrite && !order.copied && (order.status === "paid" || order.status === "fulfilled") ? (shipmentId) => undoShipmentAction.bind(null, store.slug, order.id, shipmentId) : null}
              receiptRecorded={Boolean(returns?.deliveredOn)}
            />
          )}
          {order.deliveryMethod === "pickup" ? (
            <PickupPanel
              delivery={order.deliveryKept?.kind === "pickup" ? order.deliveryKept : null}
              readyAt={order.readyForPickupAt}
              state={{ status: order.status, copied: order.copied, unitsToSend: fulfilment.unitsToSend, waitingUnits: owedUnits, editPending: Boolean(awaitingEdit), basis: fulfilment.basis, deliveredOn: returns?.deliveredOn ?? null }}
              canWrite={canWrite}
              today={todayIn(store.timeZone)}
              when={when}
              ready={readyForPickupAction.bind(null, store.slug, order.id)}
              collected={collectedAction.bind(null, store.slug, order.id)}
              words={words.handover}
            />
          ) : (
            <LocalDeliveryPanel
              delivery={order.deliveryKept?.kind === "local" ? order.deliveryKept : null}
              note={order.deliveryNote}
              phone={address.phone || order.billingAddress.phone || null}
              takenOutAt={liveShipments(order.shipments).find((s) => s.method === "local")?.createdAt ?? null}
              state={{ status: order.status, copied: order.copied, unitsToSend: fulfilment.unitsToSend, waitingUnits: owedUnits, editPending: Boolean(awaitingEdit), basis: fulfilment.basis, deliveredOn: returns?.deliveredOn ?? null }}
              canWrite={canWrite}
              today={todayIn(store.timeZone)}
              when={when}
              out={outForDeliveryAction.bind(null, store.slug, order.id)}
              delivered={markDeliveredAction.bind(null, store.slug, order.id)}
              words={words.handover}
            />
          )}
        </section>
      )}
    </>
  );
}

/** Sending the order in parcels: what was sent, the carriers that can be booked, and the parcel to send now. */
export async function OrderSending({ facts }: { facts: OrderCards }) {
  const { store, order, words, w, adminLocale, locale, money, when, canWrite, paid, toCharge, sentParcels, awaitingEdit, weekly } = facts;
  const fulfilment = order.fulfilment;
  const [returns, receipt, held, pictures, notifyOff, parcelTracking, savedCarriers, estimatedGrams] = await Promise.all([
    readReturns(store.id, order.id),
    readReceipt(store.id, order.id),
    readHeld(store.id, order.id),
    readPictures(store.id, order.id),
    readNotifyOff(store.id, store.slug),
    parcelTrackingFor(store.id, order.id),
    listCarriers(store.id),
    estimateWeightGrams(store.id, order.id),
  ]);
  const [bring, porterbuddy, helthjem] = await Promise.all([getCarrier(store.id, "bring"), getCarrier(store.id, "porterbuddy"), getCarrier(store.id, "helthjem")]);
  const trackingOf = new Map(parcelTracking.map((t) => [t.shipmentId, t]));
  const parcelRows = fulfilment.lines
    .filter((l) => l.physical)
    .map((l) => ({ lineId: l.lineId, title: l.title, sku: l.sku, ordered: l.quantity, sent: l.shipped, withdrawn: l.withdrawn, toSend: l.toSend, closed: l.closed, backordered: Math.min(l.backordered, l.toSend), backorderDays: l.backorderDays }));
  // A carrier is booked only for units still to send, and never while a change waits for the customer's payment (D174 2.1, 2.2).
  // A held card (D289) is captured before a carrier is booked: the booking card waits for it.
  const bookable = fulfilment.unitsToSend > 0 && !awaitingEdit && canWrite && order.status !== "authorized";
  // Instabox, UPS, DHL Express, PostNord, DHL Paket and nShift (D458, D459): booked for the delivery the customer chose with them, and (but Instabox)
  // for an order whose customer chose no carrier (the flat rate or one of the store's own methods), with a service delivered to the door that staff choose.
  const deliveryBookings = DELIVERY_BOOKING_CARRIERS.flatMap((id) => {
    const saved = savedCarriers.find((c) => c.carrier === id);
    if (!saved?.complete) return [];
    const chose = order.delivery?.carrier === id;
    if (!chose && (!STAFF_CHOSEN[id] || order.delivery || order.deliveryMethod !== "ship")) return [];
    const services = chose ? null : staffServices(id, saved.details);
    if (services && services.length === 0) return [];
    // Asking the carrier to collect (D459): a carrier that can, from the sender's country, with the hours the store gave on its page.
    const info = carrierInfo(id);
    const collects = info?.available.includes("collection") && (!info.collectionCountries || info.collectionCountries.includes(saved.details.senderCountry ?? ""));
    const hours = collects ? collectionHours(saved.details.collectionHours) : null;
    return [{ id, name: carrierInfo(id)?.name ?? id, test: saved.environment === "test", services, hours: hours ? `${hours.from}–${hours.to}` : null }];
  });
  // A card held to be charged when the order is sent (D289): it is sent (or handed over) as a paid one is, and the first parcel captures it.
  const sendable = paid || held?.mode === "when_sent";
  return (
    <>
      {(sendable || toCharge) && order.ships && order.deliveryMethod === "ship" && (
        <section aria-labelledby="sending" className={card}>
          <h2 id="sending" className="mb-3 text-title text-ink">
            {fulfilment.state === "partly_sent" ? w.partlySentTitle : sentParcels > 0 ? w.sentTitle : toCharge ? w.sendAndCharge : w.sendTheOrder}
          </h2>
          {weekly && toCharge && (
            <div className="mb-4 flex flex-col gap-1 text-sm">
              <p>{fillWords(w.boxDelivery, { date: formatDeliveryDate(weekly.date, locale), amount: money(order.totalMinor), card: weekly.cardLabel ? ` (${weekly.cardLabel})` : "" })}</p>
              {weekly.lastFailure && <p role="alert" className="text-danger-text">{fillWords(w.lastTry, { problem: weekly.lastFailure })}</p>}
            </div>
          )}
          <ShipmentList
            shipments={order.shipments}
            base={`/admin/${store.slug}/orders/${order.id}`}
            when={when}
            emailAgain={canWrite && order.email ? (shipmentId) => resendShippedAction.bind(null, store.slug, order.id, shipmentId) : null}
            undo={canWrite && !order.copied && (order.status === "paid" || order.status === "fulfilled") ? (shipmentId) => undoShipmentAction.bind(null, store.slug, order.id, shipmentId) : null}
            receiptRecorded={Boolean(returns?.deliveredOn)}
            words={words.parcels}
            status={(s) =>
              s.trackingNumber && !s.undone && (trackedCarrier(s) || trackingOf.has(s.id)) ? (
                <ParcelStatus
                  tracking={trackingOf.get(s.id)}
                  carrierName={s.carrier || w.theCarrier}
                  when={when}
                  words={words.tracking}
                  checkNow={trackingOf.get(s.id)?.followed ? checkParcelNowAction.bind(null, store.slug, order.id, s.id) : null}
                />
              ) : null
            }
          />
          {receipt && (
            <p className="mb-4 text-sm text-muted">
              {receipt.source === "carrier"
                ? fillWords(w.receiptCarrier, { when: when(receipt.at) })
                : receipt.source === "handover"
                  ? fillWords(w.receiptHandover, { when: when(receipt.at) })
                  : fillWords(w.receiptStaff, { when: when(receipt.at) })}
            </p>
          )}
          {bring?.complete && order.status !== "pending_payment" && !order.copied && bookable && (
            <details open={sentParcels === 0} className="mb-4 rounded-md border border-line p-4">
              <summary className="cursor-pointer text-sm font-medium">{fillWords(w.bookWith, { carrier: "Posten / Bring" })}</summary>
              <div className="mt-3">
                <BringBooking
                  storeSlug={store.slug}
                  orderId={order.id}
                  estimatedGrams={estimatedGrams}
                  test={bring.environment === "test"}
                  hasEmail={Boolean(order.email)}
                  chosen={order.delivery?.carrier === "bring" ? order.delivery : null}
                  rows={parcelRows}
                  notifyOff={notifyOff("order.sent")}
                  basis={fulfilment.basis}
                />
              </div>
            </details>
          )}
          {porterbuddy?.complete && order.delivery?.carrier === "porterbuddy" && order.delivery.window && order.status !== "pending_payment" && !order.copied && bookable && (
            <details open={sentParcels === 0} className="mb-4 rounded-md border border-line p-4">
              <summary className="cursor-pointer text-sm font-medium">{fillWords(w.bookWith, { carrier: "Porterbuddy" })}</summary>
              <div className="mt-3">
                <ChosenDeliveryBooking
                  carrierName="Porterbuddy"
                  chosenText={fillWords(w.deliveryWindow, { window: formatWindow(order.delivery.window, adminLocale, store.timeZone) })}
                  estimatedGrams={estimatedGrams}
                  test={porterbuddy.environment === "test"}
                  hasEmail={Boolean(order.email)}
                  book={porterbuddyBookAction.bind(null, store.slug, order.id)}
                  rows={parcelRows}
                  notifyOff={notifyOff("order.sent")}
                  basis={fulfilment.basis}
                />
              </div>
            </details>
          )}
          {helthjem?.complete && order.delivery?.carrier === "helthjem" && order.status !== "pending_payment" && !order.copied && bookable && (
            <details open={sentParcels === 0} className="mb-4 rounded-md border border-line p-4">
              <summary className="cursor-pointer text-sm font-medium">{fillWords(w.bookWith, { carrier: "Helthjem" })}</summary>
              <div className="mt-3">
                <ChosenDeliveryBooking
                  carrierName="Helthjem"
                  chosenText={`${order.delivery.label}${order.delivery.pickupPoint ? fillWords(w.at, { point: pickupPointLine(order.delivery.pickupPoint) }) : ""}`}
                  estimatedGrams={estimatedGrams}
                  test={helthjem.environment === "test"}
                  hasEmail={Boolean(order.email)}
                  book={helthjemBookAction.bind(null, store.slug, order.id)}
                  rows={parcelRows}
                  notifyOff={notifyOff("order.sent")}
                  basis={fulfilment.basis}
                />
              </div>
            </details>
          )}
          {order.status !== "pending_payment" &&
            !order.copied &&
            bookable &&
            deliveryBookings.map((booking) => (
              <details key={booking.id} open={sentParcels === 0 && order.delivery?.carrier === booking.id} className="mb-4 rounded-md border border-line p-4">
                <summary className="cursor-pointer text-sm font-medium">{fillWords(w.bookWith, { carrier: booking.name })}</summary>
                <div className="mt-3">
                  <ChosenDeliveryBooking
                    carrierName={booking.name}
                    chosenText={
                      order.delivery?.carrier === booking.id
                        ? `${order.delivery.label}${order.delivery.pickupPoint ? fillWords(w.at, { point: pickupPointLine(order.delivery.pickupPoint) }) : ""}`
                        : null
                    }
                    {...(booking.services ? { services: booking.services, serviceLabel: w.bookService } : {})}
                    collectLabel={booking.hours ? fillWords(w.bookCollect, { carrier: booking.name, hours: booking.hours }) : null}
                    estimatedGrams={estimatedGrams}
                    test={booking.test}
                    hasEmail={Boolean(order.email)}
                    book={carrierDeliveryBookAction.bind(null, store.slug, booking.id, order.id)}
                    rows={parcelRows}
                    notifyOff={notifyOff("order.sent")}
                    basis={fulfilment.basis}
                  />
                </div>
              </details>
            ))}
          {!canWrite ? null : awaitingEdit ? (
            <p className="text-sm text-muted">{w.changeWaitsSend}</p>
          ) : fulfilment.unitsToSend === 0 && !toCharge ? (
            <p className="text-sm text-muted">
              {fulfilment.state === "withdrawn"
                ? w.allWithdrawn
                : fulfilment.state === "closed"
                  ? w.restClosed
                  : w.nothingLeft}
            </p>
          ) : (
            <SendParcelForm
              rows={parcelRows.map((row) => ({ ...row, picture: pictures.get(row.lineId) ?? null }))}
              basis={fulfilment.basis}
              carriers={CARRIERS.map(({ id, name }) => ({ id, name: id === "other" ? w.carrierOther : name }))}
              hasEmail={Boolean(order.email)}
              whole={weekly !== null}
              submitLabel={toCharge ? w.chargeAndSend : held ? w.captureAndSend : sentParcels > 0 ? w.sendAnother : w.sendThis}
              send={sendOrderAction.bind(null, store.slug, order.id)}
              notifyOff={notifyOff("order.sent")}
            />
          )}
        </section>
      )}
    </>
  );
}
