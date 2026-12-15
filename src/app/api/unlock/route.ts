import { cookies } from "next/headers";
import { connection } from "next/server";

import { fail } from "@/lib/route-fail";
import { sameSite } from "@/lib/same-site";
import { freeReadRequest, recordFreeRead, unlockRequest, unlockStep } from "@/server/content-unlock";

/**
 * A reader opening a page's lock with their email (D974, `docs/locked-content.md`), from the site's own pages only: the first step emails
 * the store's sign-in code, the second signs them in with it; or buying a paid page (D981), the gate's *Pay* form; or keeping a page opened
 * free (D990, `FreeReadKeeper`). The lock is looked up in its owner's published page; the answer is the email box's next step or what went
 * wrong, in the reader's words.
 */
export async function POST(request: Request) {
  await connection();
  if (!sameSite(request)) return fail(403, "Locks open from their own site only.");
  // *Pay* on a paid lock (D981): the gate's plain form, answered with where to go next (payment, or the cart).
  if ((request.headers.get("content-type") ?? "").startsWith("application/x-www-form-urlencoded")) {
    const [{ buyPass }, { siteUrl }] = await Promise.all([import("@/server/page-pass"), import("@/lib/site")]);
    const origin = request.headers.get("origin");
    const to = await buyPass(await request.formData(), origin ? new URL(origin).origin : siteUrl());
    return new Response(null, { status: 303, headers: { Location: new URL(to, request.url).toString(), "Cache-Control": "no-store" } });
  }
  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > 4_000) return fail(413, "That is too long.");
    body = JSON.parse(text);
  } catch {
    return fail(400, "The email box could not be read.");
  }
  const free = freeReadRequest.safeParse(body);
  if (free.success) {
    const status = await recordFreeRead(free.data, await cookies(), process.env.NODE_ENV === "production");
    return new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  }
  const parsed = unlockRequest.safeParse(body);
  if (!parsed.success) return fail(400, "The email box could not be read.");
  const { status, answer } = await unlockStep(parsed.data);
  return Response.json(answer, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * Back from paying on a page's lock (D994, `paidPath()`) or a course's (D998): Stripe returns the buyer here with the payment's reference. A paid order is kept
 * in the store's paid cookie (necessary: the reader bought the page) and the buyer goes on to the page, which opens for this browser
 * (`paidKey()`); an order still waiting for its payment goes to its order page. An order the reference does not match is a plain 404.
 */
async function paidBack(request: Request, query: URLSearchParams): Promise<Response> {
  const [{ paidReturn }, rules] = await Promise.all([import("@/server/paid-return"), import("@/lib/paid-reads")]);
  const back = await paidReturn(query.get("paid"), { page: query.get("page"), course: query.get("course") }, query.get("session_id"));
  if (!back) return fail(404, "This order opens nothing.");
  if (back.keep) {
    const jar = await cookies();
    const name = rules.paidCookieName(back.storeId);
    jar.set(name, rules.withPaidOrder(jar.get(name)?.value, back.keep), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: rules.PAID_COOKIE_DAYS * 86_400,
    });
  }
  // The payment's reference stays out of the page's referrer.
  return new Response(null, { status: 303, headers: { Location: new URL(back.to, request.url).toString(), "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}

/**
 * A gift link followed (D992, `giftPath()`): its token is kept in the site's gift cookie (necessary: the reader asked for the page by
 * following it) and the reader is sent on to the page, which opens while the gift is good (`giftNow()`) and says so once it has ended. A
 * token that names nothing is a plain 404, whatever the reason.
 */
export async function GET(request: Request) {
  await connection();
  const query = new URL(request.url).searchParams;
  if (query.has("paid")) return paidBack(request, query);
  const token = query.get("gift");
  const [gifts, rules] = await Promise.all([import("@/server/page-gifts"), import("@/lib/page-gifts")]);
  const gift = await gifts.giftByToken(token);
  if (!gift || !token) return fail(404, "This gift link opens nothing.");
  const jar = await cookies();
  const name = rules.giftCookieName(gift.storeId);
  jar.set(name, rules.withGiftToken(jar.get(name)?.value, token), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: rules.GIFT_COOKIE_DAYS * 86_400,
  });
  const to = await gifts.giftPageUrl(gift);
  // The link's token stays out of the page's referrer.
  return new Response(null, { status: 303, headers: { Location: new URL(to, request.url).toString(), "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
