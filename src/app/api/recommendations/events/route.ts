import { after, connection } from "next/server";

import { clientAddress } from "@/lib/client-address";
import { readJson } from "@/lib/read-json";
import { recommendEvents } from "@/lib/recommendations-schema";
import { visitorKey } from "@/server/chat-turns";
import { noteFirstRequest } from "@/server/instance-start";
import { fail } from "@/lib/route-fail";
import { sameSite } from "@/lib/same-site";
import { recordRecommendEvents, takeRecommendRequest } from "@/server/recommend-events";
import { featureOn } from "@/lib/store-features";
import { visitStoreOf } from "@/server/store-facts";

/**
 * A tab's report of the recommendations it showed and the ones clicked (D139), for the owner's figures: product ids, the
 * placement, and the ranking the tab got, under a random id the tab made. No cookie is set and nothing identifies a person.
 */
export async function POST(request: Request) {
  await connection();
  noteFirstRequest("beacon", after);
  if (!sameSite(request)) return new Response(null, { status: 403 });
  const read = await readJson(request, 4_000);
  if (!read.ok) return new Response(null, { status: read.status });
  const parsed = recommendEvents.safeParse(read.value);
  if (!parsed.success) return new Response(null, { status: 400 });
  const store = await visitStoreOf(parsed.data.store);
  // A website (D178 step 5: the online shop off) shows no recommendations, so none are counted.
  if (!store || !featureOn(store, "shop")) return fail(404, "No such store.");
  const address = clientAddress(request.headers) || "unknown";
  if (!(await takeRecommendRequest(store.id, visitorKey(address), "report"))) return new Response(null, { status: 429 });
  await recordRecommendEvents(store.id, parsed.data);
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
