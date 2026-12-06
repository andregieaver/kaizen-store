import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db/client";
import type { PageType } from "@/lib/page-content";
import type { PictureJob } from "@/lib/page-ai";

import { currentActor } from "./actor";
import { savedBetween } from "./assistant-undo";
import type { PageResult } from "./pages";

/**
 * The end of the AI manager's `edit_page` (D308; code review step 2.16), in a module `site-tools.ts` loads with `import()` when a page is
 * edited, so the routes that reach the tools do not carry it (the site chunk's budget, ci-red #101): the draft saved, the versions the
 * save lies between for the chat's *Undo*, and the new sections' pictures queued as `picture` jobs of `commerce.page_ai_jobs` in the name
 * of who asked. `pictures` is null where no background work is done for the site: none is queued.
 */
export async function saveEdit(
  owner: string | null,
  accountId: string,
  page: string,
  type: PageType,
  save: () => Promise<PageResult>,
  pictures: readonly PictureJob[] | null,
  /** Whether the page is only a draft: what the tool then says of the save. */
  draftOnly: boolean,
): Promise<{ saved: PageResult; versions?: { before: string; after: string }; queued: number; words: string }> {
  const words = draftOnly ? "Saved as the draft." : "Saved as the page's draft: the site shows it as it was until it is published (publish_page).";
  const { saved, versions } = await savedBetween(owner, page, type, save);
  if (!saved.ok) return { saved, queued: 0, words };
  for (const job of pictures ?? []) {
    await db().execute(sql`
      insert into commerce.page_ai_jobs (store_id, kind, page_id, asked_by, input, acted_by)
      values (${owner}::uuid, 'picture', ${page}::uuid, ${accountId}::uuid, ${JSON.stringify(job)}::jsonb, ${currentActor()})
    `);
  }
  return { saved, versions, queued: pictures?.length ?? 0, words };
}
