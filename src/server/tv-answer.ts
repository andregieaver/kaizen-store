import "server-only";

import { adminLangOf } from "@/lib/admin-lang";
import { requirementMet } from "@/lib/store-features";
import { isTvTheme, type TvFigures, type TvLang, type TvTheme } from "@/lib/tv-board";

import { getAccount, platformCan } from "./auth";
import { checkPermission } from "./permissions";
import { getStore, storeSlugOf, type Store } from "./stores";
import { boardFigures } from "./tv-board";
import { platformBoardFigures } from "./tv-platform";
import { screenOf } from "./tv-screens";
import { siteBoardFigures } from "./tv-site";

/**
 * What `/api/tv/board` answers (D1014): the board, for a TV by its cookie or for a signed-in member who may read the store's analytics
 * (`?store=`, the owner's own screen, no pairing); otherwise what the TV should do next. Kaizena Flow's own board (D1017) is the answer for a
 * TV connected to the platform, or for someone on the platform's team (`?platform`). A link (D1020) answers its board, or `gone` once it is
 * turned off: a link never asks for a code. Every store has a board (D1023): a shop's, a website's without one, and Kaizena Flow's own store
 * shows Kaizena Flow's. Nothing in an answer names a person.
 */
export type TvAnswer =
  | { state: "new" }
  | { state: "waiting"; expiresAt: string | null }
  | { state: "board"; theme: TvTheme; lang: TvLang; figures: TvFigures }
  | { state: "off" }
  | { state: "signed_out" }
  | { state: "gone" };

export type TvReply = { answer: TvAnswer; status: number; renew: boolean };

/**
 * A store's board (D1023): a shop's when its shop is on, a website's when it is off, and Kaizena Flow's own for Kaizena Flow's store (its
 * sales are the platform's plans, D484). A closed store, or one gone, shows nothing.
 */
async function boardOf(store: Store | null, theme: TvTheme, lang: TvLang): Promise<TvAnswer> {
  if (!store || store.status === "closed") return { state: "off" };
  const figures = store.house ? await platformBoardFigures() : requirementMet(store, "shop") ? await boardFigures(store) : await siteBoardFigures(store);
  return { state: "board", theme, lang, figures };
}

export async function tvAnswer(input: { secret: unknown; link?: string | null; store: string | null; platform?: boolean; theme: unknown }): Promise<TvReply> {
  if (input.platform) {
    // Every role on the platform's team reads Plans (D510); anyone else is as signed out.
    const account = await getAccount();
    if (!platformCan(account, "plans", "read") || !account) return { answer: { state: "signed_out" }, status: 401, renew: false };
    const theme = isTvTheme(input.theme) ? input.theme : "ink";
    return { answer: { state: "board", theme, lang: adminLangOf(account.adminLocale), figures: await platformBoardFigures() }, status: 200, renew: false };
  }
  if (input.store) {
    const member = await checkPermission(input.store, "analytics:read");
    // Kaizena Flow's store shows Kaizena Flow's board: only its team works there (`store_members_house()`), and all of it reads Plans (D510).
    if (!member || (member.store.house && !platformCan(member.account, "plans", "read"))) return { answer: { state: "signed_out" }, status: 401, renew: false };
    const theme = isTvTheme(input.theme) ? input.theme : "ink";
    return { answer: await boardOf(member.store, theme, adminLangOf(member.account.adminLocale)), status: 200, renew: false };
  }
  const link = input.link ?? null;
  const screen = await screenOf(link === null ? { kind: "tv", value: input.secret } : { kind: "link", value: link });
  if (!screen) return { answer: { state: link === null ? "new" : "gone" }, status: 200, renew: false };
  // Only a TV's cookie is set again; a link is in no cookie.
  const renew = link === null && screen.renew;
  if (screen.platform) return { answer: { state: "board", theme: screen.theme, lang: screen.lang, figures: await platformBoardFigures() }, status: 200, renew };
  if (!screen.storeId) {
    const ended = screen.codeExpiresAt === null || Date.parse(screen.codeExpiresAt) <= Date.now();
    return { answer: ended ? { state: "new" } : { state: "waiting", expiresAt: screen.codeExpiresAt }, status: 200, renew: false };
  }
  const slug = await storeSlugOf(screen.storeId);
  return { answer: await boardOf(slug ? await getStore(slug) : null, screen.theme, screen.lang), status: 200, renew };
}
