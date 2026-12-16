import { cookies } from "next/headers";
import { connection, NextResponse } from "next/server";

import { TV_LINK_HEADER } from "@/lib/tv-board";
import { tvAnswer } from "@/server/tv-answer";
import { TV_COOKIE, tvCookie } from "@/server/tv-screens";

/**
 * The TV board's figures (D1014), asked for every `TV_REFRESH_MS` by `/tv`: for a TV by its cookie, or with `?store=` for a signed-in member
 * who may read the store's analytics, or with `?platform` for someone on the platform's team (Kaizena Flow's own board, D1017), or for a
 * screen opened from a link by the token in its `x-tv-link` header (D1020), never in the address. The figures are read once per store and
 * kept a few seconds for every TV that asks (`boardFigures()`).
 */

const HEADERS = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const secret = (await cookies()).get(TV_COOKIE)?.value;
  const store = url.searchParams.get("store");
  const reply = await tvAnswer({
    secret,
    link: request.headers.get(TV_LINK_HEADER),
    store: store && /^[a-z0-9-]{1,64}$/.test(store) ? store : null,
    platform: url.searchParams.has("platform"),
    theme: url.searchParams.get("theme"),
  });
  const response = NextResponse.json(reply.answer, { status: reply.status, headers: HEADERS });
  if (reply.renew && secret) response.cookies.set(tvCookie(secret, url.protocol === "https:"));
  return response;
}
