import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { blogPath } from "@/lib/blogs";
import { isPaidOrder, type PaidOrder } from "@/lib/paid-reads";
import { marketUrl } from "@/lib/paths";

import { col, typedRow } from "./typed-rows";

/**
 * Back on the page after paying (D994, `docs/locked-content.md`): where `/api/unlock?paid=…` sends a buyer Stripe brought back, and whether it
 * keeps the order in the browser's paid cookie. Loaded by the route alone.
 *
 * The order is the browser's when its payment's reference is the one Stripe returned with (`getShopperOrder()`, as the order page checks
 * it, asking Stripe about a payment still waiting). Paid, it is kept and the buyer goes on to the page, at its address under the order's
 * market (a course bought from its gate, D998: to the course); a page or course the store no longer has, or one in a store that is closed,
 * sends them to the order page instead. Not paid yet (a payment
 * still being confirmed), it is not kept and they go to the order page, which says what it waits for. Anything else answers nothing.
 */
export type PaidReturn = { storeId: string; keep: PaidOrder | null; to: string };

export async function paidReturn(orderId: unknown, place: { page?: unknown; course?: unknown }, ref: unknown): Promise<PaidReturn | null> {
  const paid = { order: typeof orderId === "string" ? orderId.toLowerCase() : "", ref: typeof ref === "string" ? ref : "" };
  const courseId = place.course ?? null;
  const pageId = courseId === null ? (place.page ?? null) : null;
  if (!isPaidOrder(paid) || !z.uuid().safeParse(courseId ?? pageId).success) return null;
  const order = await typedRow(
    z.object({ store_id: col.uuid, store_slug: col.text, market_code: col.text }),
    sql`select o.store_id, s.slug as store_slug, o.market_code from commerce.orders o
        join commerce.stores s on s.id = o.store_id and s.status = 'active'
        where o.id = ${paid.order}::uuid`,
  );
  if (!order) return null;
  const [{ getShopperOrder }, { getStore }] = await Promise.all([import("./orders"), import("./stores")]);
  const view = await getShopperOrder(order.store_id, paid.order, paid.ref);
  const store = await getStore(order.store_slug);
  if (!view || !store) return null;
  const market = store.markets.find((m) => m.code === order.market_code) ?? store.markets[0];
  if (!market) return null;
  const orderPage = marketUrl(store.slug, market.slug, `/order/${paid.order}?session_id=${encodeURIComponent(paid.ref)}`);
  const done = view.status === "paid" || view.status === "fulfilled" || view.status === "closed";
  if (!done) return { storeId: store.id, keep: null, to: orderPage };
  if (courseId !== null) {
    const course = await typedRow(
      z.object({ slug: col.text }),
      sql`select slug from commerce.courses where store_id = ${store.id}::uuid and id = ${String(courseId)}::uuid and status = 'published'`,
    );
    return { storeId: store.id, keep: paid, to: course ? marketUrl(store.slug, market.slug, `/courses/${course.slug}`) : orderPage };
  }
  const page = await typedRow(
    z.object({ slug: col.text, type: z.enum(["page", "article"]), blog: col.textOrNull }),
    sql`select p.slug, p.type, b.handle as blog from commerce.pages p
        -- An article in another of the store's blogs (D341) is at that blog's address.
        left join commerce.blogs b on p.type = 'article' and b.store_id = p.store_id and not b.main and b.id::text = p.published ->> 'blogId'
        where p.store_id = ${store.id}::uuid and p.id = ${String(pageId)}::uuid and p.type in ('page', 'article') and p.published_at is not null`,
  );
  if (!page) return { storeId: store.id, keep: paid, to: orderPage };
  const base = page.type === "article" ? blogPath(page.blog ? { main: false, handle: page.blog } : { main: true, handle: "" }) : "";
  return { storeId: store.id, keep: paid, to: marketUrl(store.slug, market.slug, `${base}/${page.slug}`) };
}
