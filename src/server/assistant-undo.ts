import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { pageOfChange } from "@/lib/change-link";
import type { PageType } from "@/lib/page-content";

import type { Principal, ToolTrail } from "./owner-assistant";
import { owned } from "./owned";
import { readVersion } from "./page-versions";
import { savePage } from "./pages";
import { col, typedRows } from "./typed-rows";

/**
 * What the chat's *Undo* needs (code review step 2.16, FA7), in a module of its own: only `edit_page` (when it saves) and the admin's
 * undo action load it, with `import()`, so the routes that reach the AI manager's engine do not carry it.
 */

/** The person's own conversations of this store, or of the platform. */
const scope = (p: Principal) => owned(p.store?.id ?? null, sql`c.store_id`);

const newestRow = z.object({ id: col.uuid, same: col.bool });

/**
 * A page's newest version, and whether the page's draft is still what it holds (code review step 2.16): what the AI manager's `edit_page`
 * reads before and after its save, so the chat's *Undo* knows the version to put back and that nothing was saved since. Null for a page
 * with no version, or another owner's.
 */
export async function newestVersion(owner: string | null, page: string, type: PageType): Promise<{ id: string; same: boolean } | null> {
  const [row] = await typedRows(
    newestRow,
    sql`
      select v.id, md5(v.content::text) = md5(p.draft::text) as same
      from commerce.page_versions v
      join commerce.pages p on p.id = v.page_id
      where v.page_id = ${page}::uuid and ${owned(owner, sql`p.store_id`)} and p.type = ${type}
      order by v.created_at desc, v.id desc
      limit 1
    `,
  );
  return row ?? null;
}

/**
 * A save of a page's draft, with the versions it lies between: the one that held the draft before it and the one it kept. None where the
 * draft was in no version, or the save kept none.
 */
export async function savedBetween<T>(owner: string | null, page: string, type: PageType, save: () => Promise<T>): Promise<{ saved: T; versions?: { before: string; after: string } }> {
  const before = await newestVersion(owner, page, type);
  const saved = await save();
  const after = before?.same ? await newestVersion(owner, page, type) : null;
  return { saved, ...(before && after && after.id !== before.id ? { versions: { before: before.id, after: after.id } } : {}) };
}

const trailRow = z.object({ tools: z.unknown() });

/** Why an Undo did nothing: the page was saved again since (`changed`), the change or its version is gone (`gone`), or the save was refused. */
export type UndoChangeResult = { ok: true } | { ok: false; problem: "changed" | "gone" | "failed" };

/**
 * *Undo* under an answer (code review step 2.16, FA7): the draft of the page a call changed, put back as it was before the call. Only the
 * person's own conversation, only a change the trail holds with its two versions, and only while the draft is still what that change
 * saved: a page saved again since is left alone, and its Versions list is where an earlier one is taken back. It saves a draft through
 * `savePage()` (never a publish), which keeps a version of its own, and marks the change undone in the trail.
 */
export async function undoChange(p: Principal, messageId: string, index: number): Promise<UndoChangeResult> {
  if (!/^[0-9a-f-]{36}$/i.test(messageId) || !Number.isInteger(index) || index < 0 || index > 500) return { ok: false, problem: "gone" };
  const [row] = await typedRows(
    trailRow,
    sql`
      select m.tools from commerce.assistant_messages m
      join commerce.assistant_conversations c on c.id = m.conversation_id
      where m.id = ${messageId}::uuid and m.role = 'assistant' and c.account_id = ${p.account.id}::uuid and ${scope(p)}
    `,
  );
  const change = ((row?.tools as ToolTrail[] | null) ?? [])[index]?.changed;
  const target = change?.undo && !change.undone ? pageOfChange(change.href) : null;
  if (!change?.undo || !target) return { ok: false, problem: "gone" };
  const owner = p.store?.id ?? null;
  const newest = await newestVersion(owner, target.page, target.type);
  if (!newest) return { ok: false, problem: "gone" };
  if (newest.id !== change.undo.after || !newest.same) return { ok: false, problem: "changed" };
  const content = await readVersion(owner, target.page, target.type, change.undo.before);
  if (!content) return { ok: false, problem: "gone" };
  const saved = await savePage(p.account, owner, target.page, content, { publish: false, type: target.type });
  if (!saved.ok) return { ok: false, problem: "failed" };
  await db().execute(sql`
    update commerce.assistant_messages m set tools = jsonb_set(m.tools, ${`{${index},changed,undone}`}::text[], 'true'::jsonb)
    from commerce.assistant_conversations c
    where m.id = ${messageId}::uuid and c.id = m.conversation_id and c.account_id = ${p.account.id}::uuid and ${owned(p.store?.id ?? null, sql`c.store_id`)}
  `);
  return { ok: true };
}
