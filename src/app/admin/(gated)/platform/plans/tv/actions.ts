"use server";

import { refresh } from "next/cache";

import type { FormState } from "@/components/admin/action-form";
import { fillWords } from "@/lib/admin-fill";
import { formRefusal } from "@/lib/form-problems";
import { TV_BOARD_WORDS } from "@/lib/admin-words/tv-board";
import { takeBudget } from "@/server/request-budget";
import { platformAction } from "@/server/store-action";
import { TV_LINKS_MAX } from "@/lib/tv-board";
import { connectScreen, disconnectScreen, installLookFonts, makeLink, updateScreen, type TvOwner } from "@/server/tv-screens";

/**
 * Kaizena Flow's own TV board's actions (D1017). Connecting, changing and disconnecting a TV change what a screen in the office shows, so
 * each needs Plans' `write`; a code try is counted per admin (`tv_connect`, with no store), as a store's member's is. Making a link (D1020)
 * needs the same, at most `TV_LINKS_MAX`.
 */

/** Kaizena Flow's TVs, changed by this admin. */
const ownerOf = (account: { id: string }): TvOwner => ({ kind: "platform", accountId: account.id });

/**
 * One action for the page's four forms, told apart by their hidden `intent` (connect, link, change, disconnect), as the store's page has:
 * each exported server function is an entry of the server-reference manifest, which `scripts/route-budget.mjs` holds.
 */
export async function platformTvAction(_state: FormState, form: FormData): Promise<FormState> {
  const intent = form.get("intent");
  const action =
    intent === "change" ? "platform.tv_change" : intent === "disconnect" ? "platform.tv_disconnect" : intent === "link" ? "platform.tv_link" : "platform.tv_connect";
  return platformAction({ area: "plans", action, answer: (message) => formRefusal(message) }, async (account, lang) => {
    const w = TV_BOARD_WORDS[lang];
    const owner = ownerOf(account);
    if (intent === "change") {
      await installLookFonts(form.get("theme"));
      if (!(await updateScreen(owner, form.get("id"), { theme: form.get("theme"), lang: form.get("lang"), name: form.get("name") }))) return formRefusal(w.gone);
      refresh();
      return { status: "ok", messages: [w.saved] };
    }
    if (intent === "disconnect") {
      const gone = await disconnectScreen(owner, form.get("id"));
      if (gone === null) return formRefusal(w.gone);
      refresh();
      return { status: "ok", messages: [fillWords(gone.link ? w.link.turnedOff : w.disconnected, { name: gone.name })] };
    }
    if (intent === "link") {
      await installLookFonts(form.get("theme"));
      const made = await makeLink(owner, { theme: form.get("theme"), lang: form.get("lang"), name: form.get("name") }, w.link.word);
      if (!made.ok) return formRefusal(fillWords(w.link.tooMany, { max: TV_LINKS_MAX }));
      refresh();
      return { status: "ok", messages: [fillWords(w.link.made, { name: made.name })] };
    }
    if (!(await takeBudget(null, "tv_connect", account.id))) return formRefusal(w.tooMany);
    await installLookFonts(form.get("theme"));
    const outcome = await connectScreen(owner, { code: form.get("code"), theme: form.get("theme"), lang: form.get("lang"), name: form.get("name") });
    if (!outcome.ok) return formRefusal(w.badCode, "code");
    refresh();
    return { status: "ok", messages: [fillWords(w.connected, { name: outcome.name })] };
  });
}
