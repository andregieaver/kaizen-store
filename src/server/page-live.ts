import "server-only";

import { createHmac } from "node:crypto";

import type { PageLive } from "@/lib/page-presence";
import { parseKey } from "@/lib/secret-box";

import type { Account } from "./auth";

/**
 * Editing a page together, live (D989, `docs/rules/admin/website.md`): the name of the page's channel, where its open editors send each
 * other their changes and what they are editing. Handed with the presence beat (`notePresence()`), only to who may change the page, and
 * known to no one else: a keyed hash of the page and the day, so a name handed out goes stale by the next day, and with it the reach of
 * someone whose access ended. Null without the settings key (no live editing then: the beat and the save's check go on, D987).
 */
export function liveChannel(owner: string | null, page: string, account: Pick<Account, "id" | "name">, now = new Date()): PageLive | null {
  const secret = parseKey(process.env.SETTINGS_ENCRYPTION_KEY);
  if (!secret) return null;
  const key = createHmac("sha256", secret).update("kaizen:page-live").digest();
  const day = now.toISOString().slice(0, 10);
  const topic = `pl:${createHmac("sha256", key).update(`${owner ?? "platform"}|${page}|${day}`).digest("hex").slice(0, 32)}`;
  return { topic, me: { id: account.id, name: account.name?.trim() || null } };
}
