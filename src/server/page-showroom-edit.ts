import "server-only";

import { pageTag } from "@/lib/cache-tags";
import { isSharedBlock, locateBlock } from "@/lib/inline-edit";
import { pageInput, type PageBlock, type PageContent } from "@/lib/page-content";
import type { ShowroomHanging, ShowroomLook } from "@/lib/showroom-choices";
import type { Made } from "@/lib/showroom/made";

import { audit, type Account } from "./auth";
import { runningTestOf } from "./experiment-admin";
import { mayLockLayout } from "./page-css-edit";
import { authorise, changeLivePage, livePage, pageFailure as fail, pageRow, revisionOf, type PageTextFailure } from "./page-text-edit";
import { refreshTagNow } from "./refresh";
import { showroomMade } from "./showroom-works";

/**
 * A showroom's look changed on the live site (D1067): signed-in staff who may change the website open *Customise* inside the room they
 * are standing in (`src/components/inline-edit/showroom-customise.tsx`), see each choice in the room as they make it, and save it to
 * that showroom of the page, without opening the page builder. Only the room changes: its look (`ShowroomBlock.look`: the light, the
 * walls, the ceiling, the floor, the frames, the lamps, the passage) and where each work hangs and how large (`ShowroomBlock.hang`,
 * D1068), in the page as visitors see it and, where the draft still has the room the page had, in the draft too, as the words changed
 * there do (`page-text-edit.ts`, whose `authorise()` says who may). Which works hang, what the page says and how the works are sold
 * stay the page builder's. Everything the browser sends is checked again as the builder's
 * save does (`pageInput`); a page in a running A/B test is not changed, a showroom shared with other pages (a global part) is changed
 * where the pages it reaches are shown, and a locked layout (D986) is changed by who may lock it, the look being part of it.
 */

const FORBIDDEN = fail(403, "forbidden", "You cannot edit this page.");
const GONE = fail(404, "not_found", "This showroom is no longer on the page. Reload the page.");
const NOT_PUBLISHED = fail(409, "not_published", "This page is not published, so there is nothing live to change. Use the page builder.");
const LOCKED = fail(403, "refused", "This page's layout is locked: its showroom's look is changed by someone who may change the site's settings.");
const runningTest = (name: string) => fail(409, "running_test", `This page is in the running A/B test "${name}". Changing it now would spoil its results: stop the test first.`);

/** A look as it is kept: only the keys that say something, in one order, so the same look always reads the same. */
export function keptLook(look: unknown): Record<string, unknown> {
  if (typeof look !== "object" || look === null || Array.isArray(look)) return {};
  const entries = Object.entries(look as Record<string, unknown>).filter(([, value]) => value !== undefined && value !== null);
  return Object.fromEntries(entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/**
 * The works hung by hand as they are kept (D1068), read in one order so the same hanging always reads the same; null for none. Only
 * what reads as a hanging: whether each place is one is the page builder's check (`pageInput`).
 */
export function keptHang(hang: unknown): ShowroomHanging | null {
  if (typeof hang !== "object" || hang === null || Array.isArray(hang)) return null;
  const { width, side, works } = hang as { width?: unknown; side?: unknown; works?: unknown };
  if (typeof works !== "object" || works === null || Array.isArray(works)) return null;
  const ids = Object.keys(works).sort();
  if (ids.length === 0) return null;
  const kept = Object.fromEntries(
    ids.map((id) => {
      const { at, scale } = ((works as Record<string, unknown>)[id] ?? {}) as { at?: Record<string, unknown>; scale?: unknown };
      return [id, { ...(at && typeof at === "object" ? { at: { room: at.room, wall: at.wall, x: at.x, y: at.y } } : {}), ...(scale !== undefined && scale !== 1 ? { scale } : {}) }];
    }),
  );
  return { ...(typeof width === "number" ? { width } : {}), ...(typeof side === "number" ? { side } : {}), works: kept } as ShowroomHanging;
}

/**
 * A short fingerprint of a look, and of the works' hanging where there is one, so a save can tell that the room changed since it was
 * read.
 */
export function lookRevision(look: unknown, hang?: unknown): string {
  const hung = keptHang(hang);
  return revisionOf(JSON.stringify(hung ? [keptLook(look), hung] : keptLook(look)));
}

/** Why a showroom's look cannot be changed on the live site, or null: said to the person, in the words of the page builder. */
function lookProblem(content: PageContent, blockId: string): PageTextFailure | null {
  const place = locateBlock(content.rows, blockId);
  if (!place || place.block.type !== "showroom") return GONE;
  if (isSharedBlock(place)) return fail(422, "refused", "This showroom is shared with other pages: change it in the page builder, where the pages it reaches are shown.");
  return null;
}

/**
 * The page with one showroom's look replaced; a look that says nothing is no look, the room as it comes. Its hanging too where one is
 * handed in: null hangs the works by the plan again, and none handed leaves the hanging as it is.
 */
function withLook(content: PageContent, blockId: string, look: Record<string, unknown>, hang?: ShowroomHanging | null): PageContent {
  const change = (block: PageBlock): PageBlock => {
    if (block.id !== blockId || block.type !== "showroom") return block;
    const rest: Record<string, unknown> = { ...block };
    delete rest.look;
    if (hang !== undefined) delete rest.hang;
    return { ...rest, ...(Object.keys(look).length > 0 ? { look: look as ShowroomLook } : {}), ...(hang ? { hang } : {}) } as PageBlock;
  };
  return {
    ...content,
    rows: content.rows.map((row) => ({
      ...row,
      columns: row.columns.map((column) => ({
        ...column,
        blocks: column.blocks.map((block) =>
          block.type === "columns" ? { ...block, columns: block.columns.map((inner) => ({ ...inner, blocks: inner.blocks.map(change) })) } : change(block),
        ),
      })),
    })),
  };
}

const roomOf = (content: PageContent, blockId: string): { look: Record<string, unknown>; hang: ShowroomHanging | null } => {
  const block = locateBlock(content.rows, blockId)?.block;
  return block?.type === "showroom" ? { look: keptLook(block.look), hang: keptHang(block.hang) } : { look: {}, hang: null };
};

export type ShowroomLookRead = { ok: true; look: ShowroomLook; hang: ShowroomHanging | null; rev: string; /** What its works are made of, by product id, for the frames that suit them (D1080): the page itself does not carry it. */ made: Record<string, Made>; account: Account };

/** Why not, for someone who may change the page: who they are comes with it, so the reason is said in the panel they opened. */
export type ShowroomLookRefusal = PageTextFailure & { account?: Account };

/**
 * A published showroom's look, for the person who may change it; who they are comes with it, for the words they are answered in. A
 * reason it cannot be changed now (a running test, a locked layout, a showroom shared with other pages) is told before anything is
 * chosen, not after, and names the person too; someone who may not change the page is told nothing more.
 */
export async function readShowroomLook(input: { store: string | null; page: string; block: string; market?: string }): Promise<ShowroomLookRead | ShowroomLookRefusal> {
  const row = await pageRow(input.page);
  if (!row) return GONE;
  const who = await authorise(input.store, row);
  if (!who) return FORBIDDEN;
  const { account } = who;
  const test = who.owner === null ? null : await runningTestOf(who.owner, input.page);
  if (test) return { ...runningTest(test.name), account };
  const { published, draftLocked } = await livePage(input.page);
  if (!published) return { ...NOT_PUBLISHED, account };
  const problem = lookProblem(published, input.block);
  if (problem) return { ...problem, account };
  if ((published.layoutLocked || draftLocked) && !(await mayLockLayout(input.store, account))) return { ...LOCKED, account };
  const { look, hang } = roomOf(published, input.block);
  const block = locateBlock(published.rows, input.block)?.block;
  const made = block?.type === "showroom" ? await showroomMade(block, { pageId: input.page, owner: who.owner, ...(input.market ? { market: input.market } : {}) }) : {};
  return { ok: true, look: look as ShowroomLook, hang, rev: lookRevision(look, hang), made, account };
}

/**
 * Changes a showroom's look, and where its works hang when a hanging is handed in (D1068: `null` hangs them by the plan again, none
 * leaves them as they hang), for the person asking. In one transaction under the page's lock: the live page, and the draft too where
 * its showroom still has the room the page had; refused when the room is no longer the one that was read (`rev`), when the page is not
 * published, is in a running A/B test or has a locked layout the person may not change, or when the result would not be a page the
 * builder could save. The answer carries the room as it was kept and its new fingerprint, for the next save.
 */
export async function saveShowroomLook(input: {
  store: string | null;
  page: string;
  block: string;
  rev: string;
  look: unknown;
  hang?: unknown;
}): Promise<{ ok: true; draftKept: boolean; look: ShowroomLook; hang: ShowroomHanging | null; rev: string } | PageTextFailure> {
  const row = await pageRow(input.page);
  if (!row) return GONE;
  const who = await authorise(input.store, row);
  if (!who) return FORBIDDEN;
  const { account, owner } = who;
  const { page, block } = input;
  if (owner !== null) {
    const test = await runningTestOf(owner, page);
    if (test) return runningTest(test.name);
  }
  const mayLock = await mayLockLayout(input.store, account);
  const asked = keptLook(input.look);
  const askedHang = input.hang === undefined ? undefined : keptHang(input.hang);
  const outcome = await changeLivePage({
    account,
    owner,
    page,
    kind: "site_showroom",
    change: (published, draft) => {
      const problem = lookProblem(published, block);
      if (problem) return problem;
      const before = roomOf(published, block);
      if (lookRevision(before.look, before.hang) !== input.rev) {
        return fail(409, "conflict", "This showroom was changed by someone else while you were changing it. Reload the page to see their version.");
      }
      if ((published.layoutLocked || draft?.layoutLocked) && !mayLock) return LOCKED;
      const checked = pageInput.safeParse(withLook(published, block, asked, askedHang));
      if (!checked.success) return fail(422, "invalid", [...new Set(checked.error.issues.map((issue) => issue.message))].join(" "));
      const next: PageContent = checked.data;
      // What the builder's own check kept of it: a name it does not know is gone, as from a page saved there.
      const { look, hang } = roomOf(next, block);
      if (lookRevision(look, hang) === input.rev) return { ok: true, next: null, nextDraft: null, look, hang, title: next.title };

      // The draft keeps its own work: it takes the room only where its showroom still has the one the page had.
      const draftRoom = draft && locateBlock(draft.rows, block)?.block.type === "showroom" ? roomOf(draft, block) : null;
      let nextDraft: PageContent | null = null;
      if (draft && draftRoom && lookRevision(draftRoom.look, draftRoom.hang) === input.rev) {
        const rechecked = pageInput.safeParse(withLook(draft, block, look, hang));
        nextDraft = rechecked.success ? rechecked.data : null;
      }
      return { ok: true, next, nextDraft, look, hang, title: next.title };
    },
  });
  // The shared change speaks of words where the page itself is gone or not published: here it is a showroom.
  if (!outcome.ok) return outcome.code === "not_found" ? GONE : outcome.code === "not_published" ? NOT_PUBLISHED : outcome;
  const { look, hang } = outcome.made;
  if (outcome.made.next !== null) {
    // Written down with where, which settings and how many works were hung by hand, never more.
    await audit(
      account.id,
      owner,
      `${owner === null ? "platform" : "store"}.${outcome.type}_showroom_edited`,
      { label: outcome.made.title, page, slug: outcome.slug, block, settings: Object.keys(look), hung: hang ? Object.keys(hang.works).length : 0, draftKept: outcome.draftKept },
      { target: { type: "page", id: page } },
    );
    // A showroom's look is the page's own body: only the page draws it, and the person is looking at it.
    refreshTagNow(pageTag(page));
  }
  return { ok: true, draftKept: outcome.draftKept, look: look as ShowroomLook, hang, rev: lookRevision(look, hang) };
}
