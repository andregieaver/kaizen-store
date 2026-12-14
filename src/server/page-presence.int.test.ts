import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { newPageContent, type PageContent } from "@/lib/page-content";
import { NO_VERSION } from "@/lib/page-presence";

import type { Account } from "./auth";
import type { PageResult } from "./pages";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {} }));

const pages = await import("./pages");
const presence = await import("./page-presence");

type Row = Record<string, unknown>;

const run = Date.now().toString(36);
let kari: Account;
let ola: Account;
let storeId: string;

const rows = (words: string) =>
  [{ id: "row-1", type: "row", layout: "1", columns: [{ id: "column-1", blocks: [{ id: "heading-1", type: "heading", text: words, level: 2 }] }] }] as PageContent["rows"];

const made = (result: PageResult) => {
  if (!result.ok) throw new Error(result.problems.join(" "));
  return result.id;
};

async function person(name: string): Promise<Account> {
  const [row] = await db().execute<Row>(sql`
    insert into commerce.accounts (email, name) values (${`${name.toLowerCase()}-${run}@example.com`}, ${name}) returning id, email
  `);
  return { id: String(row.id), email: String(row.email), name, platformAdmin: false };
}

/** The page as an editor opens it: its draft, and the version its changes are made on. */
async function opened(id: string): Promise<{ draft: PageContent; base: string }> {
  const page = await pages.getPageForEdit(storeId, id);
  if (!page) throw new Error("The page is gone.");
  return { draft: page.draft, base: page.version ?? NO_VERSION };
}

beforeAll(async () => {
  kari = await person("Kari");
  ola = await person("Ola");
  const [store] = await db().execute<Row>(sql`insert into commerce.stores (slug, name) values (${`together-${run}`}, 'Together') returning id`);
  storeId = String(store.id);
});

afterAll(async () => {
  await db().execute(sql`delete from commerce.pages where store_id = ${storeId}::uuid`);
  await closeDb();
});

describe("editing a page together (D987)", () => {
  it("refuses a save made on an older version, names who saved, and saves over it when asked", async () => {
    const id = made(await pages.savePage(kari, storeId, null, { ...newPageContent(), title: "Spring", slug: `spring-${run}`, rows: rows("Hello") }, { publish: false }));

    // Both open the page; Kari saves first.
    const hers = await opened(id);
    const his = await opened(id);
    made(await pages.savePage(kari, storeId, id, { ...hers.draft, rows: rows("Kari's words"), base: hers.base }, { publish: false }));

    // Ola's save on the version he read is refused, naming Kari; his draft is not written.
    const refused = await pages.savePage(ola, storeId, id, { ...his.draft, rows: rows("Ola's words"), base: his.base }, { publish: false });
    expect(refused.ok).toBe(false);
    if (!refused.ok) {
      expect(refused.code).toBe("changed_elsewhere");
      expect(refused.newer).toEqual({ by: "Kari", mine: false });
    }
    expect(JSON.stringify((await opened(id)).draft.rows)).toContain("Kari's words");

    // Sent again without a base (Save mine over it), it goes through; Kari's stays in Versions.
    made(await pages.savePage(ola, storeId, id, { ...his.draft, rows: rows("Ola's words") }, { publish: false }));
    expect(JSON.stringify((await opened(id)).draft.rows)).toContain("Ola's words");
    const [kept] = await db().execute<Row>(sql`select count(*)::int as n from commerce.page_versions where page_id = ${id}::uuid and content::text like '%Kari''s words%'`);
    expect(kept.n).toBe(1);

    // Saving on the version one just read is never refused, nor the same person's next save.
    const now = await opened(id);
    made(await pages.savePage(kari, storeId, id, { ...now.draft, title: "Spring again", base: now.base }, { publish: false }));
    const after = await opened(id);
    made(await pages.savePage(kari, storeId, id, { ...after.draft, title: "Spring, once more", base: after.base }, { publish: false }));

    // The same person in an older window is told it was them.
    const stale = await pages.savePage(kari, storeId, id, { ...now.draft, title: "From the old window", base: now.base }, { publish: false });
    expect(!stale.ok && stale.newer).toEqual({ by: "Kari", mine: true });
  });

  it("names who else has the page open in the last minute, and a newer version since the base", async () => {
    const id = made(await pages.savePage(kari, storeId, null, { ...newPageContent(), title: "Open", slug: `open-${run}`, rows: rows("Hi") }, { publish: false }));
    const base = (await opened(id)).base;

    expect(await presence.notePresence(kari, storeId, id, "page", base)).toEqual({ others: [], newer: null });
    expect(await presence.notePresence(ola, storeId, id, "page", base)).toEqual({ others: ["Kari"], newer: null });
    expect((await presence.notePresence(kari, storeId, id, "page", base))?.others).toEqual(["Ola"]);

    // Ola saves: Kari hears of the newer version on her next beat; without a base she is not told.
    made(await pages.savePage(ola, storeId, id, { ...(await opened(id)).draft, title: "Opened" }, { publish: false }));
    expect((await presence.notePresence(kari, storeId, id, "page", base))?.newer).toEqual({ by: "Ola", mine: false });
    expect((await presence.notePresence(kari, storeId, id, "page", undefined))?.newer).toBeNull();

    // An editor not seen for a minute counts no more; one that left is gone at once.
    await db().execute(sql`update commerce.page_editors set seen_at = now() - interval '2 minutes' where page_id = ${id}::uuid and account_id = ${ola.id}::uuid`);
    expect((await presence.notePresence(kari, storeId, id, "page", undefined))?.others).toEqual([]);
    await presence.notePresence(ola, storeId, id, "page", undefined);
    await presence.notePresence(ola, storeId, id, "page", undefined, true);
    expect((await presence.notePresence(kari, storeId, id, "page", undefined))?.others).toEqual([]);

    // Another store's page, or the wrong kind, answers nothing and writes nothing.
    expect(await presence.notePresence(kari, null, id, "page", undefined)).toBeNull();
    expect(await presence.notePresence(kari, storeId, id, "article", undefined)).toBeNull();
  });
});
