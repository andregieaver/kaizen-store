import "server-only";

import { cache } from "react";

import { db } from "@/db/client";
import { notificationPath } from "@/lib/notifications";
import { deliverySourceOf } from "@/server/delivery-source";
import { linePictures } from "@/server/home";
import { listLocations } from "@/server/inventory-locations";
import { notificationStates } from "@/server/notifications";
import type { OrderAdmin } from "@/server/order-admin";
import { orderEditability } from "@/server/order-edits";
import { orderReturnsOverview } from "@/server/order-returns";
import { orderCapture } from "@/server/payment-capture";
import { orderStockHistory } from "@/server/stock-restock";

/** What more than one card of the order page reads: each once for a page, whichever card asks first. */
export const readReturns = cache(orderReturnsOverview);
/** Who recorded that it arrived. */
export const readReceipt = cache(deliverySourceOf);
/** A card held to be charged later (D289): what is held and until when. */
export const readHeld = cache(orderCapture);
/** Whether its items can be changed now, and if not why, in words (D174 2.2: copied, unpaid, sent and the rest included). */
export const readEditability = cache(orderEditability);
export const readPictures = cache(linePictures);

/** The *Notify the customer* box follows the email's switch (2.2): off, it is drawn off with a link there, and the sender ignores a `notify` anyway. */
export const readNotifyOff = cache(async (storeId: string, storeSlug: string) => {
  const states = await notificationStates(storeId).catch(() => ({}) as Record<string, boolean>);
  return (id: string) => (states[id] === false ? `/admin/${storeSlug}/settings/notifications/${notificationPath(id)}` : null);
});

type Moved = { locationId: string; quantity: number }[];

/** Where each line's units were taken from, and where a restock goes by default (wave 3, D172): read from the order's own stock movements. */
export const readStock = cache(async (storeId: string, order: OrderAdmin) => {
  const variants = order.copied ? [] : order.lines.flatMap((l) => (l.variantId && l.delivery === "physical" ? [l.variantId] : []));
  if (variants.length === 0) return { stockByVariant: new Map<string, { taken: Moved; returned: Moved }>(), stockLocations: [] };
  const [stockByVariant, stockLocations] = await Promise.all([orderStockHistory(db(), storeId, order.id, [...new Set(variants)]), listLocations(storeId)]);
  return { stockByVariant, stockLocations };
});
