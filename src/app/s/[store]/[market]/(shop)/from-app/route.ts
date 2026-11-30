import { connection } from "next/server";

import { handoffOpensProduct, handoffPath } from "@/lib/access-handoff";
import { marketPath } from "@/lib/paths";
import { rememberHandoff } from "@/server/app-handoff";
import { resolveSellingShop } from "@/server/shop";
import { checkedHandoff, runningPlanPageOf } from "@/server/store-apps";

/**
 * Where the store's own app sends its user (D922): `?app=&ref=&ts=&sig=` signed with the app's secret, and `to`, a path of the store
 * (its pricing page). A hand-off that is the app's and fresh is kept in this browser for a day, so the plan chosen carries the app's
 * reference for its user; a user who already has a paid plan through the app goes straight to their subscription's page, where they
 * change or cancel it, unless `to` is a product's page (D923). Anything else goes to `to` with nothing kept and nothing said. Never
 * cached, never indexed, and the signature is not kept in the address after the redirect.
 */
export async function GET(request: Request, { params }: RouteContext<"/s/[store]/[market]/from-app">) {
  await connection();
  const { store, market } = await params;
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" };
  const shop = await resolveSellingShop(store, market);
  if (!shop) return new Response(null, { status: 303, headers: { ...headers, Location: "/" } });
  const query = new URL(request.url).searchParams;
  const to = handoffPath(query.get("to"));
  const handoff = await checkedHandoff(shop.store.id, { app: query.get("app"), ref: query.get("ref"), ts: query.get("ts"), sig: query.get("sig") });
  if (handoff) {
    await rememberHandoff(shop.store.id, handoff);
    // To a product's page (credits, an add-on: D923) it goes there; else someone with a running plan of the app opens it, to change it.
    const token = handoffOpensProduct(to) ? null : await runningPlanPageOf(shop.store.id, handoff.appId, handoff.ref);
    if (token) return new Response(null, { status: 303, headers: { ...headers, Location: marketPath(shop.store.slug, shop.market.slug, `/subscription/${token}`) } });
  }
  return new Response(null, { status: 303, headers: { ...headers, Location: marketPath(shop.store.slug, shop.market.slug, to === "/" ? "" : to) } });
}
