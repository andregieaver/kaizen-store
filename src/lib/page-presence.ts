/**
 * Editing a page together (D987): who else has a page open in the page builder, and whether a newer version of it was saved since this
 * editor read it. Pure, shared by the server (`src/server/page-presence.ts`, `savePage()`) and the editor.
 */

/** A version of the page saved after the editor read it: by whom (null without a name), and whether by this same person in another window. */
export type PageNewer = { by: string | null; mine: boolean };

/**
 * Editing live (D989): the page's channel, and who this editor is there (their account and name). Only for who may change the page.
 */
export type PageLive = { topic: string; me: { id: string; name: string | null } };

/**
 * What the editor hears each beat: the others with the page open (their names, null for one without a name), a newer version, and
 * the page's live channel.
 */
export type PagePresence = { others: (string | null)[]; newer: PageNewer | null; live?: PageLive };

/** A channel's name as `liveChannel()` makes it. */
export const isLiveTopic = (topic: unknown): topic is string => typeof topic === "string" && /^pl:[0-9a-f]{32}$/.test(topic);

/** How often an open editor says it is still there, while its tab is seen. */
export const PRESENCE_EVERY_MS = 20_000;

/** How long an editor counts as open after it last said so: three beats. */
export const PRESENCE_SEEN_SECONDS = 60;

/** The base an editor sends for a page that has no kept version yet. */
export const NO_VERSION = "none";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The version the editor's changes were made on, as sent with the page (`base`): a kept version's id, `null` for a page that had none,
 * or `undefined` when nothing is to be checked (the editor chose to save over a newer version, or a caller that does not say).
 */
export function baseOf(input: unknown): string | null | undefined {
  const base = typeof input === "object" && input !== null ? (input as { base?: unknown }).base : undefined;
  if (base === NO_VERSION) return null;
  return typeof base === "string" && UUID.test(base) ? base.toLowerCase() : undefined;
}
