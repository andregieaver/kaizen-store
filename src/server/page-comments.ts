import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { COMMENTS_PER_PAGE, REVIEW_COMMENTS_PER_LINK, type PageCommentItem } from "@/lib/page-comments";
import { pageTypeKey } from "@/lib/permissions";

import { getAccount, platformCan, type Account } from "./auth";
import { log } from "./log";
import { owned } from "./owned";
import { checkPageTypeAccess, memberCan } from "./permissions";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * Comments on a page (D975): the only writer of `commerce.page_comments`. The team comments in the page builder (any member who may see
 * the kind of page; resolving, reopening and deleting another's comment take the right to change it); a client comments through a page's
 * preview link (`src/server/preview-links.ts`) under the name they type, and sees only the comments left through that link. Kaizena Flow's
 * own pages take the platform team's comments; they have no preview links yet. A comment's words never change (the table's
 * trigger), and comments go with their page.
 */

/** Who is looking at a page's comments in the builder: the account, the page's store (null: Kaizena Flow's) and whether they may change it. */
export type CommentAccess = { account: Account; owner: string | null; write: boolean };

/** A row's id as the routes pass it on: anything else finds nothing. */
const ID = z.uuid();
const anId = (value: string) => ID.safeParse(value).success;

/**
 * Whether the signed-in person may read a page's comments, and change them: the platform's team for Kaizena Flow's own pages (`store`
 * null), a member of the page's store whose role can see that kind of page. Null for anyone else, and for a page that is not the store's.
 */
export async function commentAccess(store: string | null, pageId: string): Promise<CommentAccess | null> {
  if (!anId(pageId)) return null;
  const page = await typedRow(z.object({ store_id: col.uuid.nullable(), type: col.text }), sql`select store_id, type from commerce.pages where id = ${pageId}::uuid`);
  if (!page) return null;
  if (store === null) {
    // Kaizena Flow's own pages: the platform's team reads them (D510), and the roles that change its website resolve and delete.
    const account = await getAccount();
    if (!account || page.store_id !== null || !platformCan(account, "website", "read")) return null;
    return { account, owner: null, write: platformCan(account, "website") };
  }
  const member = await checkPageTypeAccess(store, page.type, "read");
  if (!member || member.store.id !== page.store_id) return null;
  // Whether they may also change it, asked without counting a refusal: a member who only sees the page is not refused anything here.
  const key = pageTypeKey(page.type, "write");
  return { account: member.account, owner: member.store.id, write: key !== null && memberCan(member, key) };
}

const ITEM = z.object({
  id: col.uuid,
  block_id: col.textOrNull,
  body: col.text,
  by: col.textOrNull,
  client: col.bool,
  mine: col.bool,
  created_at: col.timestamp,
  resolved_at: col.timestampOrNull,
});
const item = (r: z.infer<typeof ITEM>): PageCommentItem => ({
  id: r.id,
  blockId: r.block_id,
  body: r.body,
  by: r.by,
  client: r.client,
  mine: r.mine,
  createdAt: r.created_at,
  resolvedAt: r.resolved_at,
});

/** Who a list is for: a member of the team (their own comments marked), or a client through one link (only that link's comments). */
export type CommentViewer = { account: string } | { link: string };

/** A page's comments, oldest first: all of them for the team, a link's own for a client. */
export async function listPageComments(owner: string | null, pageId: string, viewer: CommentViewer): Promise<PageCommentItem[]> {
  const mine = "account" in viewer ? sql`coalesce(c.author_id = ${viewer.account}::uuid, false)` : sql`true`;
  const only = "link" in viewer ? sql`and c.link_id = ${viewer.link}::uuid` : sql``;
  const rows = await typedRows(
    ITEM,
    sql`
      select c.id, c.block_id, c.body, coalesce(c.guest_name, nullif(a.name, '')) as by, c.guest_name is not null as client, ${mine} as mine,
        c.created_at, c.resolved_at
      from commerce.page_comments c
      left join commerce.accounts a on a.id = c.author_id
      where ${owned(owner, sql`c.store_id`)} and c.page_id = ${pageId}::uuid ${only}
      order by c.created_at, c.id
      limit ${COMMENTS_PER_PAGE * 2}
    `,
  );
  return rows.map(item);
}

/** Who writes a new comment: a member of the team, or a client through a link, with the name they typed. */
export type CommentWriter = { account: Account } | { link: string; name: string };

export type AddedComment = { ok: true; comment: PageCommentItem } | { ok: false; problem: "too_many" };

/**
 * Adds a comment to a page, on one of its parts or on the whole page. The caller has checked the writer may (`commentAccess()`, or a
 * good token through `previewLinkOf()`) and cleaned the words; refused when the page holds its most open comments or the link its most.
 */
export async function addPageComment(
  owner: string | null,
  pageId: string,
  writer: CommentWriter,
  input: { blockId: string | null; body: string },
): Promise<AddedComment> {
  const open = await typedRow(
    z.object({ page: col.int, link: col.int }),
    sql`
      select count(*) filter (where resolved_at is null)::int as page,
        ${"link" in writer ? sql`count(*) filter (where link_id = ${writer.link}::uuid)::int` : sql`0`} as link
      from commerce.page_comments where ${owned(owner)} and page_id = ${pageId}::uuid
    `,
  );
  if ((open?.page ?? 0) >= COMMENTS_PER_PAGE || (open?.link ?? 0) >= REVIEW_COMMENTS_PER_LINK) return { ok: false, problem: "too_many" };
  const account = "account" in writer ? writer.account : null;
  const row = await typedRow(
    z.object({ id: col.uuid, created_at: col.timestamp }),
    sql`
      insert into commerce.page_comments (store_id, page_id, block_id, body, author_id, guest_name, link_id)
      values (${owner}::uuid, ${pageId}::uuid, ${input.blockId}, ${input.body}, ${account?.id ?? null}::uuid,
        ${"name" in writer ? writer.name : null}, ${"link" in writer ? writer.link : null}::uuid)
      returning id, created_at
    `,
  );
  log("info", "page_comment.added", { store: owner, page: pageId, comment: row!.id, client: account === null });
  return {
    ok: true,
    comment: {
      id: row!.id,
      blockId: input.blockId,
      body: input.body,
      by: account ? account.name || null : (writer as { name: string }).name,
      client: account === null,
      mine: true,
      createdAt: row!.created_at,
      resolvedAt: null,
    },
  };
}

/** Marks a comment resolved, or open again; the time it was resolved, null when reopened, or false when there was no such comment. */
export async function resolvePageComment(access: CommentAccess, pageId: string, commentId: string, resolved: boolean): Promise<string | null | false> {
  if (!anId(commentId) || !access.write) return false;
  const row = await typedRow(
    z.object({ resolved_at: col.timestampOrNull }),
    sql`
      update commerce.page_comments
      set resolved_at = ${resolved ? sql`now()` : sql`null`}, resolved_by = ${resolved ? access.account.id : null}::uuid
      where id = ${commentId}::uuid and page_id = ${pageId}::uuid and ${owned(access.owner)}
      returning resolved_at
    `,
  );
  return row ? row.resolved_at : false;
}

/** Deletes a comment: one's own, or anyone's for a person who may change the page. True when it was there. */
export async function deletePageComment(access: CommentAccess, pageId: string, commentId: string): Promise<boolean> {
  if (!anId(commentId)) return false;
  const whose = access.write ? sql`` : sql`and author_id = ${access.account.id}::uuid`;
  const rows = await db().execute(sql`
    delete from commerce.page_comments
    where id = ${commentId}::uuid and page_id = ${pageId}::uuid and ${owned(access.owner)} ${whose}
    returning id
  `);
  if (rows.length > 0) log("info", "page_comment.deleted", { store: access.owner, page: pageId, comment: commentId });
  return rows.length > 0;
}
