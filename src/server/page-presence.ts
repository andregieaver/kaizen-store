import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import type { PageType } from "@/lib/page-content";
import { PRESENCE_SEEN_SECONDS, type PageNewer, type PagePresence } from "@/lib/page-presence";

import type { Account } from "./auth";
import { owned } from "./owned";
import { col, typedRow, typedRows, type Executor } from "./typed-rows";

/**
 * Editing a page together (D987, `docs/rules/admin/website.md`): the page builder says every twenty seconds that it has a page open, and
 * hears who else has and whether a newer version was saved since it read the page; `savePage()` refuses a save over a newer version.
 */

/**
 * The page's newest kept version (D305), with who saved it: the version an editor's changes are made on. A save, a publish and a change on
 * the live site each keep one (`keepVersion()`), and a shared part brought up to date from another page keeps none, so it is no conflict.
 */
export async function newestVersion(page: string, account: string, executor: Executor = db()): Promise<{ id: string; newer: PageNewer } | null> {
  const row = await typedRow(
    z.object({ id: col.uuid, by: col.textOrNull, mine: col.bool }),
    sql`
      select v.id, nullif(a.name, '') as by, v.created_by is not distinct from ${account}::uuid as mine
      from commerce.page_versions v left join commerce.accounts a on a.id = v.created_by
      where v.page_id = ${page}::uuid
      order by v.created_at desc, v.id desc
      limit 1
    `,
    executor,
  );
  return row ? { id: row.id, newer: { by: row.by, mine: row.mine } } : null;
}

/**
 * One beat of an open editor: it is on the page now (or, `leaving`, no longer), and hears the others seen in the last minute and a
 * version newer than `base` (the newest it read; null for none, undefined when it does not ask). Null for a page that is not the owner's
 * of that kind.
 */
export async function notePresence(
  account: Pick<Account, "id">,
  owner: string | null,
  page: string,
  type: PageType,
  base: string | null | undefined,
  leaving = false,
): Promise<PagePresence | null> {
  const known = await typedRow(
    z.object({ id: col.uuid }),
    sql`select p.id from commerce.pages p where p.id = ${page}::uuid and ${owned(owner, sql`p.store_id`)} and p.type = ${type}`,
  );
  if (!known) return null;
  if (leaving) {
    await db().execute(sql`delete from commerce.page_editors where page_id = ${page}::uuid and account_id = ${account.id}::uuid`);
    return { others: [], newer: null };
  }
  await db().execute(sql`
    insert into commerce.page_editors (page_id, account_id, seen_at) values (${page}::uuid, ${account.id}::uuid, now())
    on conflict (page_id, account_id) do update set seen_at = excluded.seen_at
  `);
  // An editor that closed without saying so is gone after a minute; its row after an hour.
  await db().execute(sql`delete from commerce.page_editors where page_id = ${page}::uuid and seen_at < now() - interval '1 hour'`);
  const others = await typedRows(
    z.object({ name: col.textOrNull }),
    sql`
      select nullif(a.name, '') as name
      from commerce.page_editors e join commerce.accounts a on a.id = e.account_id
      where e.page_id = ${page}::uuid and e.account_id <> ${account.id}::uuid
        and e.seen_at > now() - make_interval(secs => ${PRESENCE_SEEN_SECONDS})
      order by e.seen_at desc, e.account_id
      limit 5
    `,
  );
  const newest = base === undefined ? null : await newestVersion(page, account.id);
  return { others: others.map((o) => o.name), newer: newest && newest.id !== base ? newest.newer : null };
}
