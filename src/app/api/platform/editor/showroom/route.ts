import { connection } from "next/server";
import { z } from "zod";

import { ADMIN_LANG_FACTS, adminLangOf } from "@/lib/admin-lang";
import { sameSite } from "@/lib/same-site";
import { invalid, reply } from "@/server/editor-replies";
import { showroomLiveWords } from "@/lib/showroom-live-words";
import { readShowroomLook, saveShowroomLook } from "@/server/page-showroom-edit";
import { showroomSettingsWords } from "@/server/showroom-words";

/**
 * A showroom's look changed on the live site (D1067): the look of one showroom of a published page, read for the person who may change
 * it with the panel's words in their admin language (GET), and the look they chose saved (POST). Asked by *Customise* inside the room,
 * which appears only for them, so the pages themselves stay the same for everyone and cached. Each call finds out again whose page it
 * is and whether the person may change its website (`src/server/page-showroom-edit.ts`); on a store's own domain the editing pass
 * answers as for the words (D193); nothing is cached.
 */

const BODY_MAX = 4000;

const where = {
  /** A store's slug, or none for Kaizena Flow's own pages. */
  store: z.string().regex(/^[a-z0-9][a-z0-9-]{0,62}$/).nullable(),
  page: z.uuid(),
  block: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
};
const readInput = z.object(where);
// The look itself is checked as the page builder's save checks it (`pageInput`, in `saveShowroomLook()`): here only its shape.
const saveInput = z.object({ ...where, rev: z.string().regex(/^[0-9a-f]{16}$/), look: z.record(z.string().max(40), z.union([z.string().max(40), z.number(), z.boolean()])) });

export async function GET(request: Request) {
  if (!sameSite(request)) return reply({ ok: false, code: "forbidden", message: "You cannot edit this page." }, 403);
  await connection();
  const params = new URL(request.url).searchParams;
  const parsed = readInput.safeParse({ store: params.get("store") || null, page: params.get("page"), block: params.get("block") });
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
  return result.ok ? reply(result, 200) : reply(result, result.status);
}
