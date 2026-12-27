import { after, connection } from "next/server";
import { z } from "zod";

import { ADMIN_LANG_FACTS, adminLangOf } from "@/lib/admin-lang";
import { sameSite } from "@/lib/same-site";
import { invalid, reply } from "@/server/editor-replies";
import { showroomLiveWords } from "@/lib/showroom-live-words";
import { readShowroomLook, saveShowroomLook } from "@/server/page-showroom-edit";
import { lightPageNow } from "@/server/showroom-light-jobs";
import { showroomSettingsWords } from "@/server/showroom-words";

/**
 * A showroom's look changed on the live site (D1067), and its works hung by hand (D1068): the look and the hanging of one showroom of a
 * published page, read for the person who may change them with the panel's words in their admin language (GET), and what they chose
 * saved (POST). Asked by *Customise* inside the room,
 * which appears only for them, so the pages themselves stay the same for everyone and cached. Each call finds out again whose page it
 * is and whether the person may change its website (`src/server/page-showroom-edit.ts`); on a store's own domain the editing pass
 * answers as for the words (D193); nothing is cached.
 */

// A look, and thirty works' places on the walls (D1068) with as many kept for works that left the collection.
const BODY_MAX = 12_000;

const where = {
  /** A store's slug, or none for Kaizena Flow's own pages. */
  store: z.string().regex(/^[a-z0-9][a-z0-9-]{0,62}$/).nullable(),
  page: z.uuid(),
  block: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
};
/** `market`: the one the page is for, so the works are read as they hang there. */
const readInput = z.object({ ...where, market: z.string().regex(/^[a-z0-9-]{1,40}$/).optional() });
// The look and the hanging are checked as the page builder's save checks them (`pageInput`, in `saveShowroomLook()`): here only their
// shape. A hanging left out leaves the works as they hang; `null` hangs them by the plan again. Whatever `ShowroomHanging` holds must be
// named here, for a key that is not is dropped without a word: the works nobody gave a size would shrink as they are saved.
const saveInput = z.object({
  ...where,
  rev: z.string().regex(/^[0-9a-f]{16}$/),
  look: z.record(z.string().max(40), z.union([z.string().max(40), z.number(), z.boolean()])),
  hang: z.object({ width: z.number().optional(), side: z.number().optional(), works: z.record(z.string().max(40), z.record(z.string().max(8), z.unknown())) }).nullable().optional(),
});

export async function GET(request: Request) {
  if (!sameSite(request)) return reply({ ok: false, code: "forbidden", message: "You cannot edit this page." }, 403);
  await connection();
  const params = new URL(request.url).searchParams;
  const parsed = readInput.safeParse({ store: params.get("store") || null, page: params.get("page"), block: params.get("block"), market: params.get("market") ?? undefined });
  if (!parsed.success) return invalid();
  const { account, ...result } = await readShowroomLook(parsed.data);
  // Someone who may not change the page is told that and nothing more: no words, so no button.
  if (!account) return reply(result, result.ok ? 403 : result.status);
  const lang = adminLangOf(account.adminLocale);
  const words = showroomLiveWords(await showroomSettingsWords(lang), ADMIN_LANG_FACTS[lang].tag);
  return reply({ ...result, words }, result.ok ? 200 : result.status);
}

export async function POST(request: Request) {
  if (!sameSite(request)) return reply({ ok: false, code: "forbidden", message: "You cannot edit this page." }, 403);
  await connection();
  const raw = await request.text();
  if (raw.length > BODY_MAX) return invalid();
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return invalid();
  }
  const parsed = saveInput.safeParse(json);
  if (!parsed.success) return invalid();
  const result = await saveShowroomLook(parsed.data);
  // A photoreal room's light (D1080) is asked for once the answer has gone back: whoever saved it stands in the room and waits for it.
  if (result.ok && result.look.photo) after(() => lightPageNow(parsed.data.page));
  return result.ok ? reply(result, 200) : reply(result, result.status);
}
