"use server";

import { refresh } from "next/cache";

import type { FormState } from "@/components/admin/action-form";
import { fillWords } from "@/lib/admin-fill";
import { formRefusal } from "@/lib/form-problems";
import { TV_BOARD_WORDS } from "@/lib/admin-words/tv-board";
import { isTvTheme, TV_FONTS } from "@/lib/tv-board";
import { installFonts } from "@/server/fonts";
import { takeBudget } from "@/server/request-budget";
import { storeAction } from "@/server/store-action";
import { connectScreen, disconnectScreen, updateScreen } from "@/server/tv-screens";

/**
 * The TV board's actions (D1014), bound to the store's slug. Connecting, changing and disconnecting a TV change what a screen in a room
 * shows, so each needs `analytics:write`; a code try is counted per member (`tv_connect`), so six characters cannot be guessed from here.
 */

/** The look's typefaces, fetched once for the whole platform the first time a TV is given it; a failure only shows the fallback font. */
async function lookFonts(theme: FormDataEntryValue | null): Promise<void> {
  if (isTvTheme(theme)) await installFonts(TV_FONTS[theme]);
}

/** A TV showing a code becomes the store's, in the look picked. */
export async function connectTvAction(storeSlug: string, _state: FormState, form: FormData): Promise<FormState> {
  return storeAction({ store: storeSlug, key: "analytics:write", action: "analytics.tv_connect", answer: (message) => formRefusal(message) }, async (member, lang) => {
    const w = TV_BOARD_WORDS[lang];
    if (!(await takeBudget(member.store.id, "tv_connect", member.account.id))) return formRefusal(w.tooMany);
    // The look's typefaces first, so the TV has them when it first shows the board.
    await lookFonts(form.get("theme"));
    const outcome = await connectScreen(member, { code: form.get("code"), theme: form.get("theme"), lang: form.get("lang"), name: form.get("name") });
    if (!outcome.ok) return formRefusal(w.badCode, "code");
    refresh();
    return { status: "ok", messages: [fillWords(w.connected, { name: outcome.name })] };
  });
}

/** A connected TV's look, language or name. */
export async function updateTvAction(storeSlug: string, _state: FormState, form: FormData): Promise<FormState> {
  return storeAction({ store: storeSlug, key: "analytics:write", action: "analytics.tv_change", answer: (message) => formRefusal(message) }, async (member, lang) => {
    const w = TV_BOARD_WORDS[lang];
    await lookFonts(form.get("theme"));
    const changed = await updateScreen(member, form.get("id"), { theme: form.get("theme"), lang: form.get("lang"), name: form.get("name") });
    if (!changed) return formRefusal(w.gone);
    refresh();
    return { status: "ok", messages: [w.saved] };
  });
}

/** A TV is let go: it shows a new code. */
export async function disconnectTvAction(storeSlug: string, _state: FormState, form: FormData): Promise<FormState> {
  return storeAction({ store: storeSlug, key: "analytics:write", action: "analytics.tv_disconnect", answer: (message) => formRefusal(message) }, async (member, lang) => {
    const w = TV_BOARD_WORDS[lang];
    const name = await disconnectScreen(member, form.get("id"));
    if (name === null) return formRefusal(w.gone);
    refresh();
    return { status: "ok", messages: [fillWords(w.disconnected, { name })] };
  });
}
