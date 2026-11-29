import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import { cookies } from "next/headers";
import { z } from "zod";

import { parseKey } from "@/lib/secret-box";

/**
 * A checked hand-off (D922), remembered in this browser while the shopper chooses a plan: the store's own app and its reference for its
 * user, for a day, sealed with Kaizena Flow's own key so a shopper cannot write another reference into it. Read by *Choose plan*
 * (`choosePlanAction()`), which marks the cart with it; the order and the subscription take it from the cart.
 */

const DAY_SECONDS = 24 * 60 * 60;
const cookieName = (storeId: string) => `app_${storeId}`;
const SEALED = z.object({ app: z.string(), ref: z.string(), exp: z.number() });

function mac(storeId: string, body: string): string | null {
  const key = parseKey(process.env.SETTINGS_ENCRYPTION_KEY);
  if (!key) return null;
  const derived = createHmac("sha256", key).update("kaizen:app-handoff").digest();
  return createHmac("sha256", derived).update(`${storeId}.${body}`).digest("base64url");
}

/** Keeps a checked hand-off in this browser for a day. */
export async function rememberHandoff(storeId: string, handoff: { appId: string; ref: string }): Promise<void> {
  const body = Buffer.from(JSON.stringify({ app: handoff.appId, ref: handoff.ref, exp: Math.floor(Date.now() / 1000) + DAY_SECONDS })).toString("base64url");
  const seal = mac(storeId, body);
  if (!seal) return;
  (await cookies()).set(cookieName(storeId), `${body}.${seal}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DAY_SECONDS,
  });
}

/** The hand-off this browser keeps for the store, while it is sealed by us and has not run out; else null. */
export async function rememberedHandoff(storeId: string): Promise<{ appId: string; ref: string } | null> {
  const value = (await cookies()).get(cookieName(storeId))?.value;
  if (!value) return null;
  const [body, seal] = value.split(".");
  const expected = body ? mac(storeId, body) : null;
  if (!body || !seal || !expected || seal.length !== expected.length || !timingSafeEqual(Buffer.from(seal), Buffer.from(expected))) return null;
  try {
    const parsed = SEALED.safeParse(JSON.parse(Buffer.from(body, "base64url").toString("utf8")));
    if (!parsed.success || parsed.data.exp < Math.floor(Date.now() / 1000)) return null;
    return { appId: parsed.data.app, ref: parsed.data.ref };
  } catch {
    return null;
  }
}
