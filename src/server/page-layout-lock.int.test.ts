import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { newPageContent, type PageContent } from "@/lib/page-content";

import type { Account } from "./auth";
import type { PageResult } from "./pages";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {} }));

const pages = await import("./pages");

type Row = Record<string, unknown>;

const run = Date.now().toString(36);
let owner: Account;
let storeId: string;

const rows = (words: string, level: 2 | 3 = 2, n = 1) =>
  [
    {
      id: `row-${n}`,
      type: "row",
      layout: "1",
      columns: [{ id: `column-${n}`, blocks: [{ id: `heading-${n}`, type: "heading", text: words, level }] }],
    },
  ] as PageContent["rows"];

const made = (result: PageResult) => {
  if (!result.ok) throw new Error(result.problems.join(" "));
  return result.id;
};

/** The draft as the editor reads it, changed as the person changed it. */
async function edited(id: string, change: (page: PageContent) => PageContent): Promise<PageContent> {
  const page = await pages.getPageForEdit(storeId, id);
  if (!page) throw new Error("The page is gone.");
  return change(page.draft);
}

beforeAll(async () => {
  const [account] = await db().execute<Row>(sql`
    insert into commerce.accounts (email, name) values (${`lock-${run}@example.com`}, 'Owner') returning id, email
  `);
  owner = { id: String(account.id), email: String(account.email), name: "Owner", platformAdmin: false };
  const [store] = await db().execute<Row>(sql`insert into commerce.stores (slug, name) values (${`lock-${run}`}, 'Locks') returning id`);
  storeId = String(store.id);
});

afterAll(async () => {
  await db().execute(sql`delete from commerce.pages where store_id = ${storeId}::uuid`);
  await closeDb();
});

describe("a locked layout (D986)", () => {
  it("lets who may not lock it change the words, never the layout, the CSS or the lock", async () => {
    const slug = `about-${run}`;
    const id = made(
      await pages.savePage(owner, storeId, null, { ...newPageContent(), title: "About", slug, rows: rows("Hello"), layoutLocked: true }, { publish: false, mayLock: true }),
    );

    // Words and the page's own settings: saved.
    const words = await edited(id, (page) => ({ ...page, title: "About us", rows: rows("Hello there") }));
    made(await pages.savePage(owner, storeId, id, words, { publish: false }));
    const saved = await pages.getPageForEdit(storeId, id);
    expect(saved?.draft.layoutLocked).toBe(true);
    expect(saved?.draft.title).toBe("About us");

    // The layout, its CSS and the lock: refused, and the draft stays.
    const refusedWith = async (change: (page: PageContent) => PageContent, problem: RegExp) => {
      const result = await pages.savePage(owner, storeId, id, await edited(id, change), { publish: false });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.problems.join(" ")).toMatch(problem);
    };
    await refusedWith((page) => ({ ...page, rows: rows("Hello there", 3) }), /layout is locked/);
    await refusedWith((page) => ({ ...page, rows: [...page.rows, ...rows("More", 2, 2)] }), /layout is locked/);
    await refusedWith((page) => ({ ...page, css: ".hello { color: red; }" }), /layout is locked/);
    await refusedWith((page) => ({ ...page, layoutLocked: undefined }), /lock or unlock/);
    expect((await pages.getPageForEdit(storeId, id))?.draft.rows).toEqual(rows("Hello there"));

    // Who may lock it changes anything, and unlocks it; then anyone changes the layout.
    made(await pages.savePage(owner, storeId, id, await edited(id, (page) => ({ ...page, rows: rows("Hello there", 3) })), { publish: false, mayLock: true }));
    made(await pages.savePage(owner, storeId, id, await edited(id, (page) => ({ ...page, layoutLocked: undefined })), { publish: false, mayLock: true }));
    made(await pages.savePage(owner, storeId, id, await edited(id, (page) => ({ ...page, rows: rows("Hello there", 2) })), { publish: false }));
  });

  it("does not let who may not lock a layout make a locked page", async () => {
    const result = await pages.savePage(
      owner,
      storeId,
      null,
      { ...newPageContent(), title: "New", slug: `new-${run}`, rows: rows("New"), layoutLocked: true },
      { publish: false },
    );
    expect(result.ok).toBe(false);
  });
});
