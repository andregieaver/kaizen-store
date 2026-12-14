import { connection } from "next/server";

import { fail } from "@/lib/route-fail";
import { sameSite } from "@/lib/same-site";
import { unlockRequest, unlockStep } from "@/server/content-unlock";

/**
 * A reader opening a page's lock with their email (D974, `docs/locked-content.md`), from the site's own pages only: the first step emails
 * the store's sign-in code, the second signs them in with it. The lock is looked up in its owner's published page; the answer is the email
 * box's next step or what went wrong, in the reader's words.
 */
export async function POST(request: Request) {
  await connection();
  if (!sameSite(request)) return fail(403, "Locks open from their own site only.");
  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > 4_000) return fail(413, "That is too long.");
    body = JSON.parse(text);
  } catch {
    return fail(400, "The email box could not be read.");
  }
  const parsed = unlockRequest.safeParse(body);
  if (!parsed.success) return fail(400, "The email box could not be read.");
  const { status, answer } = await unlockStep(parsed.data);
  return Response.json(answer, { status, headers: { "Cache-Control": "no-store" } });
}
