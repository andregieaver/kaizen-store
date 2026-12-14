"use server";

import { z } from "zod";

import { PAGE_TYPES, type PageType } from "@/lib/page-content";
import { baseOf, type PagePresence } from "@/lib/page-presence";
import { pageTypeKey } from "@/lib/permissions";
import { notePresence } from "@/server/page-presence";
import { platformAction, storeAction } from "@/server/store-action";

const quiet = (): PagePresence | null => null;

/**
 * The page builder's beat (D987): the page is open (or, `leaving`, no longer), and the answer says who else has it open and whether a
 * version newer than `base` was saved. One action for a store's pages (those who may read that kind of page) and, with `storeSlug` null,
 * Kaizena Flow's own (the platform's website area): each server action is an entry in every route that imports it. A refusal or a
 * failure answers nothing, and the bar stays as it was.
 */
export async function pagePresenceAction(storeSlug: string | null, type: PageType, id: string, base: string | null, leaving: boolean): Promise<PagePresence | null> {
  if (!PAGE_TYPES.includes(type) || !z.uuid().safeParse(id).success) return null;
  const newerThan = base === null ? undefined : baseOf({ base });
  if (storeSlug === null) {
    return platformAction({ area: "website", action: "page.presence", answer: quiet }, (account) => notePresence(account, null, id, type, newerThan, leaving === true));
  }
  const key = pageTypeKey(type, "read");
  if (!key) return null;
  return storeAction({ store: storeSlug, key, action: "page.presence", answer: quiet }, (member) =>
    notePresence(member.account, member.store.id, id, type, newerThan, leaving === true),
  );
}
