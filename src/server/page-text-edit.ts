import "server-only";

import { createHash } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { applyBlockEdit, blockWords, inlineProblem, locateBlock, type BlockEdit } from "@/lib/inline-edit";
import { pageInput, parsePageContent, type PageContent, type PageType, type RichTextDoc } from "@/lib/page-content";
import type { TextStyle } from "@/lib/text-styles";

import { audit, getAccount, type Account } from "./auth";
import { runningTestOf } from "./experiment-admin";
import { keepVersion } from "./page-versions";
import { pageTag, pagesTag } from "@/lib/cache-tags";
import { listFacts, sameListFacts } from "@/lib/page-list-facts";
import { checkPageTypeAccess, checkPassPageTypeAccess } from "./permissions";
import { refreshTagNow } from "./refresh";
import { listTextStyles } from "./text-styles";
import { owned } from "./owned";
import { col, typedRow } from "./typed-rows";

/**
 * Editing a page's words on the live site (D192): signed-in staff who may change the website press a heading or a text on the page
 * they are looking at and type in it (`src/components/inline-edit/site-editor.tsx`), without opening the page builder. Only the words
 * of a heading or a rich text of the page's own change, in the page as visitors see it (what is published) and, where the draft still
 * has the same words there, in the draft too, so the next publish does not take them back; a draft that has other words for it is
 * left as it is, its builder having work in it. Everything the browser sends is checked again as the page builder's save does
 * (`pageInput`), and a page in a running A/B test is not changed.
 */

type Row = Record<string, unknown>;

/** Why an edit was not made: the status to answer with and words for the person. */
export type PageTextFailure = {
  ok: false;
  status: 400 | 403 | 404 | 409 | 422;
  code: "forbidden" | "not_found" | "not_published" | "running_test" | "refused" | "conflict" | "invalid";
  message: string;
};

/** A refusal of a change on the live site, as its routes answer it. */
export const pageFailure = (status: PageTextFailure["status"], code: PageTextFailure["code"], message: string): PageTextFailure => ({ ok: false, status, code, message });
const fail = pageFailure;

const FORBIDDEN = fail(403, "forbidden", "You cannot edit this page.");
const runningTest = (name: string) => fail(409, "running_test", `This page is in the running A/B test "${name}". Changing it now would spoil its results: stop the test first.`);
const GONE = fail(404, "not_found", "This text is no longer on the page. Reload the page.");

/** The kinds of page whose words are edited in place: the ones the site draws with `PageArticle`. */
const EDITABLE_TYPES: readonly PageType[] = ["page", "article"];

/** A short fingerprint of a block's words, so a save can tell that they changed since they were read. */
export const revisionOf = (words: string): string => createHash("sha256").update(words).digest("hex").slice(0, 16);

/** The page as it is stored: unauthorised, only to find out whose it is and what kind. */
export async function pageRow(page: string): Promise<Row | null> {
  const [row] = await db().execute<Row>(sql`select id, store_id, type from commerce.pages where id = ${page}::uuid`);
  return row ?? null;
}

/** Who may change this page's words: a platform admin for Kaizen's own pages, a member whose role can change the website for a store's. */
export async function authorise(store: string | null, row: Row): Promise<{ account: Account; owner: string | null } | null> {
  const type = String(row.type) as PageType;
  if (!EDITABLE_TYPES.includes(type)) return null;
  if (store === null) {
    const account = await getAccount();
    return account?.platformAdmin && row.store_id === null ? { account, owner: null } : null;
  }
  // The admin's own sign-in, else the pass it gave the browser on the store's own domain (D193).
  const member = (await checkPageTypeAccess(store, type, "write")) ?? (await checkPassPageTypeAccess(store, type, "write"));
  return member && member.store.id === String(row.store_id) ? { account: member.account, owner: member.store.id } : null;
}

/**
 * The page visitors see, as it is stored now (null when it is not published), whose it is, and whether its draft's layout is locked
 * (D986): for someone `authorise()` already let in, and for the job that works out a showroom's light (D1080). The one read of the live
 * page that the tools on the site share (its words, a showroom's look).
 */
export async function livePage(page: string): Promise<{ store: string | null; published: PageContent | null; draftLocked: boolean }> {
  const row = await typedRow(
    z.object({ store_id: col.uuid.nullable(), published: z.unknown(), draft_locked: col.bool }),
    sql`
      select store_id, published, coalesce(draft -> 'layoutLocked' = 'true'::jsonb, false) as draft_locked
      from commerce.pages where id = ${page}::uuid
    `,
  );
  return { store: row?.store_id ?? null, published: parsePageContent(row?.published), draftLocked: row?.draft_locked ?? false };
}

/** What a change makes of the live page: the page to store (null: nothing changed, nothing is written) and the draft where it follows. */
type LiveChange<Made> = ({ ok: true; next: PageContent | null; nextDraft: PageContent | null } & Made) | PageTextFailure;

/**
 * One change to the page visitors see, made on the site (its words D191, a showroom's look D1067), for someone already allowed to. In
 * one transaction under the page's lock: `change` is handed the page and its draft as they are stored and answers the page to store and
 * the draft where it follows (null leaves the draft as it is), or the reason not to; what is stored is kept as a version of `kind`.
 */
export async function changeLivePage<Made extends object>(input: {
  account: Account;
  owner: string | null;
  page: string;
  kind: "site_text" | "site_showroom";
  change: (published: PageContent, draft: PageContent | null) => LiveChange<Made>;
}): Promise<{ ok: true; made: Made & { next: PageContent | null }; draftKept: boolean; slug: string; type: PageType } | PageTextFailure> {
  const { account, owner, page } = input;
  return db().transaction(async (tx) => {
    const row = await typedRow(
      z.object({ slug: col.text, type: col.text, draft: z.unknown(), published: z.unknown() }),
      sql`
        select slug, type, draft, published from commerce.pages
        where id = ${page}::uuid and ${owned(owner)} and type in ('page', 'article')
        for update
      `,
      tx,
    );
    if (!row) return GONE;
    const published = parsePageContent(row.published);
    if (!published) return fail(409, "not_published", "This page is not published, so there is nothing live to edit. Use the page builder.");
    const draft = parsePageContent(row.draft);
    const made = input.change(published, draft);
    if (!made.ok) return made;
    if (made.next !== null) {
      await tx.execute(sql`
        update commerce.pages set
          published = ${JSON.stringify(made.next)}::jsonb,
          draft = case when ${made.nextDraft !== null}::boolean then ${JSON.stringify(made.nextDraft ?? {})}::jsonb else draft end,
          updated_at = now(), updated_by = ${account.id}::uuid
        where id = ${page}::uuid and ${owned(owner)}
      `);
      await keepVersion(tx, { owner, page, kind: input.kind, content: JSON.stringify(made.next), account: account.id });
    }
    return { ok: true, made, draftKept: draft !== null && made.next !== null && made.nextDraft === null, slug: row.slug, type: row.type as PageType };
  });
}

/** What the page shows now, and the words of one of its blocks to edit. */
export type PageTextRead = (
  | { ok: true; kind: "heading"; text: string; rev: string }
  | { ok: true; kind: "richText"; doc: RichTextDoc; rev: string }
) & {
  /** The site's text styles, to put on the words being edited (D393 step 2); never made or changed here. */
  styles: TextStyle[];
};

/** The words of a heading or a text of a published page, for the person who may change them. */
export async function readPageText(input: { store: string | null; page: string; block: string }): Promise<PageTextRead | PageTextFailure> {
  const row = await pageRow(input.page);
  if (!row) return GONE;
  const who = await authorise(input.store, row);
  if (!who) return FORBIDDEN;
  // Told before anything is typed, not after.
  const test = who.owner === null ? null : await runningTestOf(who.owner, input.page);
  if (test) return runningTest(test.name);
  const { published } = await livePage(input.page);
  if (!published) return fail(409, "not_published", "This page is not published, so there is nothing live to edit. Use the page builder.");
  const problem = inlineProblem(published.rows, input.block);
  if (problem) return fail(422, "refused", problem);
  const { block } = locateBlock(published.rows, input.block)!;
  const rev = revisionOf(blockWords(block));
  const styles = await listTextStyles(who.owner);
  return block.type === "heading"
    ? { ok: true, kind: "heading", text: block.text, rev, styles }
    : { ok: true, kind: "richText", doc: (block as { doc: RichTextDoc }).doc, rev, styles };
}

/**
 * Changes a block's words, for someone already allowed to (`savePageText()` asks). In one transaction under the page's lock: the live
 * page, and the draft too where it has the same words in that block; the write is refused when the words are no longer the ones that
 * were read (`rev`), when the page is not published, is in a running A/B test, or the result would not be a page the builder could save.
 */
export async function applyPageText(input: {
  account: Account;
  owner: string | null;
  page: string;
  block: string;
  rev: string;
  edit: BlockEdit;
}): Promise<{ ok: true; draftKept: boolean } | PageTextFailure> {
  const { account, owner, page, block, rev, edit } = input;
  if (owner !== null) {
    const test = await runningTestOf(owner, page);
    if (test) return runningTest(test.name);
  }
  const outcome = await changeLivePage({
    account,
    owner,
    page,
    kind: "site_text",
    change: (published, draft) => {
      const live = locateBlock(published.rows, block);
      if (!live) return GONE;
      if (revisionOf(blockWords(live.block)) !== rev) {
        return fail(409, "conflict", "This text was changed by someone else while you were editing it. Reload the page to see their version.");
      }
      const edited = applyBlockEdit(published, block, edit);
      if (!edited.ok) return fail(422, "refused", edited.problem);
      const checked = pageInput.safeParse(edited.content);
      if (!checked.success) return fail(422, "invalid", [...new Set(checked.error.issues.map((issue) => issue.message))].join(" "));
      const next: PageContent = checked.data;

      // The draft keeps its own work: it takes the words only where it still has the ones the page had.
      const draftBlock = draft ? locateBlock(draft.rows, block) : null;
      const follows = Boolean(draft && draftBlock && draftBlock.block.type === live.block.type && blockWords(draftBlock.block) === blockWords(live.block));
      let nextDraft: PageContent | null = null;
      if (draft && follows) {
        const drafted = applyBlockEdit(draft, block, edit);
        const rechecked = drafted.ok ? pageInput.safeParse(drafted.content) : null;
        nextDraft = rechecked?.success ? rechecked.data : null;
      }
      // A heading's or a text's words can be the page's excerpt (`pageExcerpt()`), which other pages show (bloat review step 2.14).
      return { ok: true, next, nextDraft, title: next.title, site: !sameListFacts(listFacts(published), listFacts(next)) };
    },
  });
  if (!outcome.ok) return outcome;
  // Written down with where and what kind, never the words.
  await audit(
    account.id,
    owner,
    `${owner === null ? "platform" : "store"}.${outcome.type}_text_edited`,
    { label: outcome.made.title, page, slug: outcome.slug, block, kind: edit.kind, draftKept: outcome.draftKept },
    { target: { type: "page", id: page } },
  );
  // The storefront's cached page at once, as the person is looking at the page they changed; its menus, grids and lists only when what
  // they show of it changed (bloat review step 2.14).
  refreshTagNow(pageTag(page));
  if (outcome.made.site) refreshTagNow(pagesTag(owner));
  return { ok: true, draftKept: outcome.draftKept };
}

/** The same for the person asking: finds out whose page it is and whether they may change it. */
export async function savePageText(input: { store: string | null; page: string; block: string; rev: string; edit: BlockEdit }): Promise<{ ok: true; draftKept: boolean } | PageTextFailure> {
  const row = await pageRow(input.page);
  if (!row) return GONE;
  const who = await authorise(input.store, row);
  if (!who) return FORBIDDEN;
  return applyPageText({ account: who.account, owner: who.owner, page: input.page, block: input.block, rev: input.rev, edit: input.edit });
}
