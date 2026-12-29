import { connection } from "next/server";

import { clientAddress } from "@/lib/client-address";
import { readJson } from "@/lib/read-json";
import { fail } from "@/lib/route-fail";
import { sameSite } from "@/lib/same-site";
import { formVisitor } from "@/server/forms";
import { requestQuote } from "@/server/quote-requests";

/**
 * A shopper asking for a quote (D431), from a product's page (its variants and quantities) or from the cart (its lines, read from the cart
 * itself), from the store's own pages only. The answer says it was received, what to correct, or that it was refused (too many, not offered).
 */
export async function POST(request: Request) {
  await connection();
  if (!sameSite(request)) return fail(403, "Requests come from the store's own pages only.");
  const read = await readJson(request, 20_000);
  if (!read.ok) return read.status === 413 ? fail(413, "That is too long.") : fail(400, "The request could not be read.");
  const body = read.value;
  const address = clientAddress(request.headers) || "unknown";
  const path = typeof (body as { path?: unknown })?.path === "string" ? String((body as { path: string }).path).slice(0, 500) : "/";
  const { status, body: answer } = await requestQuote(body, formVisitor(address), path, request.headers.get("cookie"));
  return Response.json(answer, { status, headers: { "Cache-Control": "no-store" } });
}
