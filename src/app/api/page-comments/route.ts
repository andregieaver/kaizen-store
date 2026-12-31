import { connection } from "next/server";
import { z } from "zod";

import { COMMENT_MAX, cleanCommentText, commentBlockId } from "@/lib/page-comments";
import { readJson } from "@/lib/read-json";
import { sameSite } from "@/lib/same-site";
import { addPageComment, commentAccess, deletePageComment, listPageComments, resolvePageComment } from "@/server/page-comments";

/**
 * The team's comments on a page (D975), for the page builder's Comments panel: the page's comments (GET), a new one (POST), one resolved or
 * reopened (PATCH) and one deleted (DELETE). Each call finds out again whose page it is and what the signed-in person may do with it
 * (`commentAccess()`): a member who may see the kind of page reads and comments, one who may change it resolves and deletes; Kaizena
 * Flow's own pages (`store` none) are the platform team's. Nothing is cached.
 */

const HEADERS = { "Cache-Control": "private, no-store" };
const BODY_MAX = 20_000;

const reply = (body: Record<string, unknown>, status = 200) => Response.json(body, { status, headers: HEADERS });
const refuse = (status: number, message: string) => reply({ ok: false, message }, status);
const UNREAD = "That could not be read. Reload the page and try again.";
const FORBIDDEN = "You cannot see this page's comments.";

const where = {
  /** A store's slug, or none for Kaizena Flow's own pages. */
  store: z.string().regex(/^[a-z0-9][a-z0-9-]{0,62}$/).nullable(),
  page: z.uuid(),
};
const addInput = z.object({ ...where, block: z.string().nullable().optional(), body: z.string() });
const resolveInput = z.object({ ...where, id: z.uuid(), resolved: z.boolean() });
const deleteInput = z.object({ ...where, id: z.uuid() });

/** The body, or nothing when it is too long or not JSON: the shape check then refuses it. */
async function sentBody(request: Request): Promise<unknown> {
  const read = await readJson(request, BODY_MAX);
  return read.ok ? read.value : null;
}

export async function GET(request: Request) {
  if (!sameSite(request)) return refuse(403, FORBIDDEN);
  await connection();
  const params = new URL(request.url).searchParams;
  const parsed = z.object(where).safeParse({ store: params.get("store") || null, page: params.get("page") });
  if (!parsed.success) return refuse(400, UNREAD);
  const access = await commentAccess(parsed.data.store, parsed.data.page);
  if (!access) return refuse(403, FORBIDDEN);
  const comments = await listPageComments(access.owner, parsed.data.page, { account: access.account.id });
  return reply({ ok: true, comments, write: access.write });
}

export async function POST(request: Request) {
  if (!sameSite(request)) return refuse(403, FORBIDDEN);
  await connection();
  const parsed = addInput.safeParse(await sentBody(request));
  if (!parsed.success) return refuse(400, UNREAD);
  const body = cleanCommentText(parsed.data.body, COMMENT_MAX);
  if (!body) return refuse(422, `Write a comment of up to ${COMMENT_MAX} characters.`);
  const access = await commentAccess(parsed.data.store, parsed.data.page);
  if (!access) return refuse(403, FORBIDDEN);
  const added = await addPageComment(access.owner, parsed.data.page, { account: access.account }, { blockId: commentBlockId(parsed.data.block), body });
  if (!added.ok) return refuse(409, "This page has as many open comments as it can hold. Resolve some first.");
  return reply({ ok: true, comment: added.comment });
}

export async function PATCH(request: Request) {
  if (!sameSite(request)) return refuse(403, FORBIDDEN);
  await connection();
  const parsed = resolveInput.safeParse(await sentBody(request));
  if (!parsed.success) return refuse(400, UNREAD);
  const access = await commentAccess(parsed.data.store, parsed.data.page);
  if (!access) return refuse(403, FORBIDDEN);
  if (!access.write) return refuse(403, "Only people who may change this page resolve its comments.");
  const resolvedAt = await resolvePageComment(access, parsed.data.page, parsed.data.id, parsed.data.resolved);
  if (resolvedAt === false) return refuse(404, "That comment is no longer there. Reload the comments.");
  return reply({ ok: true, resolvedAt });
}

export async function DELETE(request: Request) {
  if (!sameSite(request)) return refuse(403, FORBIDDEN);
  await connection();
  const parsed = deleteInput.safeParse(await sentBody(request));
  if (!parsed.success) return refuse(400, UNREAD);
  const access = await commentAccess(parsed.data.store, parsed.data.page);
  if (!access) return refuse(403, FORBIDDEN);
  const gone = await deletePageComment(access, parsed.data.page, parsed.data.id);
  if (!gone) return refuse(404, "That comment is no longer there, or it is not yours to delete.");
  return reply({ ok: true });
}
