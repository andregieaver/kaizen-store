import { AdminLink } from "@/components/admin/ui/link";
import { fulfilmentEventText } from "@/lib/fulfilment-events-text";
import { opsEventText } from "@/lib/order-ops-events-text";
import { disputeEventText } from "@/lib/payment-facts";
import { captureEventText } from "@/lib/capture";
import { isReturnEvent, eventSentence } from "@/lib/return-admin";
import type { OrderEvent } from "@/server/orders";
import { fillWords } from "@/lib/admin-fill";
import type { OrderMessages } from "@/lib/admin-messages/order.en";
import { RETURNS_WORDS } from "@/lib/admin-words/returns";

/** One line of an order's history, in words. */
export function EventLine({ event, money, currency, base, locationNames, words, more }: { event: OrderEvent; /** Events named by their own feature. */ more: Record<string, string>; money: (minor: number) => string; currency: string; base: string; locationNames: Record<string, string>; words: OrderMessages }) {
  const w = words.page;
  const label = words.events[event.type] ?? more[event.type] ?? event.type;
  const data = event.data as Record<string, unknown>;
  // A withdrawal or return's own steps (D153), in words, with a link to the return.
  if (isReturnEvent(event.type)) {
    return (
      <>
        {eventSentence(event.type, data, currency, undefined, RETURNS_WORDS.en)}
        {typeof data.returnId === "string" && typeof data.number === "string" && (
          <>
            {" · "}
            <AdminLink href={`${base}/returns/${data.returnId}`} className="underline">
              {data.number}
            </AdminLink>
          </>
        )}
      </>
    );
  }
  // Draft orders and the wave 3 operations (D173), in words.
  // Disputes (D288), in words.
  const dispute = disputeEventText(event.type, data, money);
  if (dispute !== null) return <>{dispute}</>;
  // A held card and its capture (D289), in words.
  const captureLine = captureEventText(event.type, data, money);
  if (captureLine !== null) return <>{captureLine}</>;
  const ops = opsEventText(event.type, data, money);
  if (ops !== null) return <>{ops}</>;
  // Parcels and changes of the order (D174), in words.
  const parcel = fulfilmentEventText(event.type, data, money);
  if (parcel !== null) return <>{parcel}</>;
  if (event.type === "note.added") {
    return (
      <>
        <span className="font-medium">{w.note}</span>
        {fillWords(w.noteBy, { by: String(data.by ?? w.staff) })}{" "}
        <span className="whitespace-pre-wrap">{String(data.note ?? "")}</span>
      </>
    );
  }
  if (event.type === "order.refunded" || event.type === "order.restocked") {
    const restocked = (data.restocked as { sku: string; quantity: number; locationId?: string }[] | undefined) ?? [];
    return (
      <>
        {label}
        {Number(data.amount) > 0 && ` ${money(Number(data.amount))}`}
        {data.reason ? ` · ${String(data.reason)}` : ""}
        {restocked.length > 0 && fillWords(w.backInStock, { lines: restocked.map((r) => `${r.quantity} × ${r.sku}${r.locationId && locationNames[r.locationId] ? fillWords(w.atPlace, { place: locationNames[r.locationId] }) : ""}`).join(", ") })}
      </>
    );
  }
  if (event.type === "stock.backordered") {
    const sold = (data.lines as { sku: string; quantity: number }[] | undefined) ?? [];
    return (
      <>
        {label}
        {sold.length > 0 && `: ${sold.map((r) => `${r.quantity} × ${r.sku}`).join(", ")}`}
      </>
    );
  }
  return <>{label}</>;
}
