"use server";

import { z } from "zod";

import { PAGE_TYPES, type PageType } from "@/lib/page-content";
import { baseOf, type PagePresence } from "@/lib/page-presence";
import { can, pageTypeKey } from "@/lib/permissions";
import { liveChannel } from "@/server/page-live";
import { notePresence } from "@/server/page-presence";
import { platformAction, storeAction } from "@/server/store-action";

const quiet = (): PagePresence | null => null;

/**
 * The page builder's beat (D987): the page is open (or, `leaving`, no longer), and the answer says who else has it open and whether a
 * version newer than `base` was saved. One action for a store's pages (those who may read that kind of page) and, with `storeSlug` null,
 * Kaizena Flow's own (the platform's website area): each server action is an entry in every route that imports it. A refusal or a
 * failure answers nothing, and the bar stays as it was. Who may change the page also hears its live channel (D989).
 */
export async function pagePresenceAction(storeSlug: string | null, type: PageType, id: string, base: string | null, leaving: boolean): Promise<PagePresence | null> {
  if (!PAGE_TYPES.includes(type) || !z.uuid().safeParse(id).success) return null;
  const newerThan = base === null ? undefined : baseOf({ base });
  if (storeSlug === null) {
    // The platform's website area to write: who may change Kaizena Flow's pages.
    return platformAction({ area: "website", action: "page.presence", answer: quiet }, async (account) => {
      const heard = await notePresence(account, null, id, type, newerThan, leaving === true);
      const live = heard && !leaving ? liveChannel(null, id, account) : null;
      return heard && live ? { ...heard, live } : heard;
    });
  }
  const key = pageTypeKey(type, "read");
  if (!key) return null;
  const write = pageTypeKey(type, "write");
  return storeAction({ store: storeSlug, key, action: "page.presence", answer: quiet }, async (member) => {
    const heard = await notePresence(member.account, member.store.id, id, type, newerThan, leaving === true);
    const live = heard && !leaving && write && can(member, write) ? liveChannel(member.store.id, id, member.account) : null;
    return heard && live ? { ...heard, live } : heard;
  });
}
