import "server-only";

import { readJson } from "@/lib/read-json";
import { fail } from "@/lib/route-fail";
import { BODY_MAX } from "@/lib/support-visitor-schema";

/**
 * A visitor's request body to the chat (D216, `docs/support.md` 5.3): JSON of at most `BODY_MAX` characters, or the response to give. Its
 * own file, so what loads the chat's shared steps (`support-route.ts`) for something else does not load the reader and the schemas too.
 */
export async function readBody(request: Request): Promise<unknown | Response> {
  const read = await readJson(request, BODY_MAX);
  if (read.ok) return read.value;
  return read.status === 413 ? fail(413, "That message is too long.") : fail(400, "The chat could not read that message.");
}
