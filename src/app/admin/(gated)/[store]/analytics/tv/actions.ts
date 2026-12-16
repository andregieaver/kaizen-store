"use server";

import { refresh } from "next/cache";

import type { FormState } from "@/components/admin/action-form";
import { fillWords } from "@/lib/admin-fill";
import { formRefusal } from "@/lib/form-problems";
import { TV_BOARD_WORDS } from "@/lib/admin-words/tv-board";
import { takeBudget } from "@/server/request-budget";
import { storeAction } from "@/server/store-action";
import { TV_LINKS_MAX } from "@/lib/tv-board";
import { connectScreen, disconnectScreen, installLookFonts, makeLink, updateScreen, type TvOwner } from "@/server/tv-screens";

/**
 * The TV board's actions (D1014), bound to the store's slug. Connecting, changing and disconnecting a TV change what a screen in a room
 * shows, so each needs `analytics:write`; a code try is counted per member (`tv_connect`), so six characters cannot be guessed from here.
 * Making a link (D1020) hands out the board, so it needs the same; an owner has at most `TV_LINKS_MAX`.
 */

/** The store's TVs, changed by this member. */
const ownerOf = (member: { store: { id: string }; account: { id: string } }): TvOwner => ({ kind: "store", storeId: member.store.id, accountId: member.account.id });

/**
 * One action for the page's four forms, told apart by their hidden `intent` (connect, link, change, disconnect): each exported server
 * function is an entry of the server-reference manifest, which `scripts/route-budget.mjs` holds, so the page adds one, not four.
 */
export async function tvScreenAction(storeSlug: string, _state: FormState, form: FormData): Promise<FormState> {
  const intent = form.get("intent");
  if (intent === "change") return changeTv(storeSlug, form);
  if (intent === "disconnect") return disconnectTv(storeSlug, form);
  if (intent === "link") return linkTv(storeSlug, form);
  return connectTv(storeSlug, form);
}

/** A link that shows the store's board on any screen, in the look picked. */
function linkTv(storeSlug: string, form: FormData): Promise<FormState> {
  return storeAction({ store: storeSlug, key: "analytics:write", action: "analytics.tv_link", answer: (message) => formRefusal(message) }, async (member, lang) => {
    const w = TV_BOARD_WORDS[lang];
    await installLookFonts(form.get("theme"));
    const outcome = await makeLink(ownerOf(member), { theme: form.get("theme"), lang: form.get("lang"), name: form.get("name") }, w.link.word);
    if (!outcome.ok) return formRefusal(fillWords(w.link.tooMany, { max: TV_LINKS_MAX }));
    refresh();
    return { status: "ok", messages: [fillWords(w.link.made, { name: outcome.name })] };
  });
}

/** A TV showing a code becomes the store's, in the look picked. */
function connectTv(storeSlug: string, form: FormData): Promise<FormState> {
  return storeAction({ store: storeSlug, key: "analytics:write", action: "analytics.tv_connect", answer: (message) => formRefusal(message) }, async (member, lang) => {
    const w = TV_BOARD_WORDS[lang];
    if (!(await takeBudget(member.store.id, "tv_connect", member.account.id))) return formRefusal(w.tooMany);
    await installLookFonts(form.get("theme"));
    const outcome = await connectScreen(ownerOf(member), { code: form.get("code"), theme: form.get("theme"), lang: form.get("lang"), name: form.get("name") });
    if (!outcome.ok) return formRefusal(w.badCode, "code");
    refresh();
    return { status: "ok", messages: [fillWords(w.connected, { name: outcome.name })] };
  });
}

/** A connected TV's look, language or name. */
function changeTv(storeSlug: string, form: FormData): Promise<FormState> {
  return storeAction({ store: storeSlug, key: "analytics:write", action: "analytics.tv_change", answer: (message) => formRefusal(message) }, async (member, lang) => {
    const w = TV_BOARD_WORDS[lang];
    await installLookFonts(form.get("theme"));
    const changed = await updateScreen(ownerOf(member), form.get("id"), { theme: form.get("theme"), lang: form.get("lang"), name: form.get("name") });
    if (!changed) return formRefusal(w.gone);
    refresh();
    return { status: "ok", messages: [w.saved] };
  });
}

/** A TV is let go: it shows a new code. A link is turned off: a screen that opens it says it ended. */
function disconnectTv(storeSlug: string, form: FormData): Promise<FormState> {
  return storeAction({ store: storeSlug, key: "analytics:write", action: "analytics.tv_disconnect", answer: (message) => formRefusal(message) }, async (member, lang) => {
    const w = TV_BOARD_WORDS[lang];
    const gone = await disconnectScreen(ownerOf(member), form.get("id"));
    if (gone === null) return formRefusal(w.gone);
    refresh();
    return { status: "ok", messages: [fillWords(gone.link ? w.link.turnedOff : w.disconnected, { name: gone.name })] };
  });
}
