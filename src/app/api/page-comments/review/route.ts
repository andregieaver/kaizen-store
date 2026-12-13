import { connection } from "next/server";
import { z } from "zod";

import { COMMENT_MAX, GUEST_NAME_MAX, cleanCommentText, commentBlockId } from "@/lib/page-comments";
import { sameSite } from "@/lib/same-site";
import { addPageComment, listPageComments } from "@/server/page-comments";
import { previewLinkOf } from "@/server/preview-links";
import { budgetVisitor, takeBudget } from "@/server/request-budget";

/**
 * A client's comments through a page's preview link (D975), for the review page the link opens (`/admin/account/share/[token]`): the
 * comments left through that link (`op: "list"`) and a new one under the name they typed (`op: "add"`). Only POST, so the token travels in
 * the body, never in an address a log keeps; a token that opens nothing (wrong, revoked, expired, a theme's) answers the same 404. A new
 * comment counts against the visitor's and the store's budget (`review_comment`) and the link's cap.
 */

const HEADERS = { "Cache-Control": "private, no-store" };
const BODY_MAX = 20_000;

const reply = (body: Record<string, unknown>, status = 200) => Response.json(body, { status, headers: HEADERS });
const refuse = (status: number, message: string) => reply({ ok: false, message }, status);
const UNREAD = "That could not be read. Reload the page and try again.";
const CLOSED = "This link no longer opens the page. Ask whoever sent it for a new one.";

const input = z.discriminatedUnion("op", [
  z.object({ op: z.literal("list"), token: z.string().max(200) }),
  z.object({ op: z.literal("add"), token: z.string().max(200), name: z.string(), block: z.string().nullable().optional(), body: z.string() }),
]);

export async function POST(request: Request) {
  if (!sameSite(request)) return refuse(403, "Comments come from the review page only.");
  await connection();
  const raw = await request.text();
  if (raw.length > BODY_MAX) return refuse(413, `Write a comment of up to ${COMMENT_MAX} characters.`);
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return refuse(400, UNREAD);
  }
  const parsed = input.safeParse(json);
  if (!parsed.success) return refuse(400, UNREAD);
  const open = await previewLinkOf(parsed.data.token);
  if (!open || open.kind !== "page") return refuse(404, CLOSED);
  if (parsed.data.op === "list") {
    return reply({ ok: true, comments: await listPageComments(open.storeId, open.pageId, { link: open.linkId }) });
  }
  const name = cleanCommentText(parsed.data.name, GUEST_NAME_MAX, false);
  if (!name) return refuse(422, `Write your name, up to ${GUEST_NAME_MAX} characters, so the team knows who commented.`);
  const body = cleanCommentText(parsed.data.body, COMMENT_MAX);
  if (!body) return refuse(422, `Write a comment of up to ${COMMENT_MAX} characters.`);
  if (!(await takeBudget(open.storeId, "review_comment", budgetVisitor(request.headers)))) {
    return refuse(429, "That is a lot of comments at once. Wait a little and send it again.");
  }
  const added = await addPageComment(open.storeId, open.pageId, { link: open.linkId, name }, { blockId: commentBlockId(parsed.data.block), body });
  if (!added.ok) return refuse(409, "This page has as many comments as it can take for now. Ask the team to look at the ones you left.");
  return reply({ ok: true, comment: added.comment });
}
