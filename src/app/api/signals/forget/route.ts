import { connection } from "next/server";
import { z } from "zod";

import { answer } from "@/lib/beacon-answer";
import { readJson } from "@/lib/read-json";
import { sameSite } from "@/lib/same-site";
import { getOpenStore } from "@/server/stores";
import { log } from "@/server/log";
import { forgetRecordings } from "@/server/recordings";
import { budgetVisitor, takeBudget } from "@/server/request-budget";

/**
 * A visitor's browser asks for its recordings to be deleted (D656, `docs/heatmaps-and-recordings.md` 8.3): on a withdrawal, on the Cookies
 * page's button, or when leftover ids are found. No consent is asked (withdrawing must work after withdrawal). Same site, at most 4,000
 * bytes, always an empty 204.
 */
const MAX_BYTES = 4000;
const body = z.object({ store: z.string().regex(/^[a-z0-9-]{1,63}$/), ids: z.array(z.string()).max(51) });

export async function POST(request: Request) {
  await connection();
  try {
    if (!sameSite(request)) return answer(403);
    const read = await readJson(request, MAX_BYTES, "bytes");
    if (!read.ok) return answer(read.status === 413 ? 413 : 204);
    const parsed = body.safeParse(read.value);
    if (!parsed.success) return answer(204);
    const store = await getOpenStore(parsed.data.store);
    if (!store || !(await takeBudget(store.id, "forget", budgetVisitor(request.headers)))) return answer(204);
    await forgetRecordings(parsed.data);
  } catch (error) {
    log("warn", "recordings.forget_failed", {}, error);
  }
  return answer(204);
}
