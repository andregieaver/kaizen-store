import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { statusNoteBody } from "@/lib/projects";

import type { Membership } from "./auth";
import { memberCan } from "./permissions";
import { projectsGuard, type ProjectsResult } from "./projects-errors";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * A task's status updates (D1037): one sentence each on where the task stands, the newest shown under its title. Anyone who may change
 * projects adds one; nobody edits one, and only who wrote it deletes it. The task's newest (`checklist_items.status_note`) is kept by the
 * table's trigger, never here. Read with the list (`checklistDetail()`).
 */

const WRITE = "projects:write" as const;

/** A status update added to a task of the store, as `member`. */
export async function addStatusNote(member: Membership, itemId: string, raw: string): Promise<ProjectsResult<{ id: string }>> {
  if (!memberCan(member, WRITE)) return { ok: false, problem: "forbidden" };
  return insertStatusNote(member.store.id, member.account.id, itemId, raw);
}

/** The write itself, for a caller that has checked the permission (the AI manager's tool, as the person it acts for). */
export async function insertStatusNote(storeId: string, accountId: string | null, itemId: string, raw: string): Promise<ProjectsResult<{ id: string }>> {
  const body = statusNoteBody.safeParse(raw);
  if (!body.success) return { ok: false, problem: "invalid", fields: ["body"] };
  return projectsGuard(async () => {
    const made = await typedRow(
      z.object({ id: col.uuid }),
      sql`
        insert into commerce.checklist_item_status_notes (store_id, item_id, written_by, body)
        select ${storeId}::uuid, i.id, ${accountId}::uuid, ${body.data} from commerce.checklist_items i where i.store_id = ${storeId}::uuid and i.id = ${itemId}::uuid
        returning id
      `,
    );
    return made ? { ok: true, id: made.id } : { ok: false, problem: "not_found" };
  });
}

/** A status update deleted by who wrote it; the task then shows the newest left. */
export async function deleteStatusNote(member: Membership, id: string): Promise<ProjectsResult> {
  if (!memberCan(member, WRITE)) return { ok: false, problem: "forbidden" };
  const gone = await typedRows(
    z.object({ id: col.uuid }),
    sql`delete from commerce.checklist_item_status_notes where store_id = ${member.store.id}::uuid and id = ${id}::uuid and written_by = ${member.account.id}::uuid returning id`,
  );
  return gone.length > 0 ? { ok: true } : { ok: false, problem: "not_found" };
}
