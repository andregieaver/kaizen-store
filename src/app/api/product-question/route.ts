import { connection } from "next/server";

import { clientAddress } from "@/lib/client-address";
import { readJson } from "@/lib/read-json";
import { fail } from "@/lib/route-fail";
import { sameSite } from "@/lib/same-site";
import { formVisitor } from "@/server/forms";
import { askProductQuestion, productQuestionRequest } from "@/server/product-questions";

/**
 * A shopper's question about a product (D431), from a product layout's question part on the store's own pages: to the store's support inbox
 * with the product attached, or emailed while the desk is off. The answer is a page form's (`FormResponse`).
 */
export async function POST(request: Request) {
  await connection();
  if (!sameSite(request)) return fail(403, "Questions come from the store's own pages only.");
  const read = await readJson(request, 40_000);
  if (!read.ok) return read.status === 413 ? fail(413, "That is too long.") : fail(400, "The question could not be read.");
  const parsed = productQuestionRequest.safeParse(read.value);
  if (!parsed.success) return fail(400, "The question could not be read.");
  const address = clientAddress(request.headers) || "unknown";
  const { status, body: answer } = await askProductQuestion(parsed.data, formVisitor(address));
  return Response.json(answer, { status, headers: { "Cache-Control": "no-store" } });
}
