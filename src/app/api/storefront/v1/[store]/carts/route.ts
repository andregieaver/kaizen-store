import { readJson } from "@/lib/read-json";
import { STOREFRONT_BODY_MAX, newCartBody } from "@/lib/storefront-api";
import { makeApiCart, readApiCart } from "@/server/api-carts";
import { asStorefront, sfJson, sfOptions, sfProblem } from "@/server/storefront-route";

/**
 * Makes a cart the store keeps (D398): `{ lines? }`, each line put in with the store's own checks. Answers the cart as `GET /carts/{cart}`
 * does, with its key (`cart`), a secret only the caller holds.
 */
export async function POST(request: Request, { params }: RouteContext<"/api/storefront/v1/[store]/carts">) {
  const { store } = await params;
  const read = await readJson(request, STOREFRONT_BODY_MAX);
  // No body, or one that is not JSON, makes an empty cart; one past the limit is refused rather than losing its lines unseen.
  const body = newCartBody.safeParse(read.ok ? (read.value ?? {}) : read.status === 413 ? null : {});
  if (!body.success) return sfProblem(400, "invalid_cart", "Send { lines?: [{ variantId, quantity }] }.");
  return asStorefront(request, store, async (caller) => {
    const made = await makeApiCart(caller, body.data.lines);
    if (!made) return sfProblem(404, "no_such_market", "The token's market is no longer offered.");
    const cart = await readApiCart(caller, made.key);
    return cart ? sfJson(cart, 201) : sfProblem(404, "no_such_market", "The token's market is no longer offered.");
  });
}

export const OPTIONS = sfOptions;
