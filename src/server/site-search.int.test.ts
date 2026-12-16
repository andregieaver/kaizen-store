import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { newPageContent, type PageContent } from "@/lib/page-content";
import { searchSiteDocs } from "@/lib/site-search";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {} }));

const { siteSearchDocs } = await import("./site-search");
const { makeCapacityStore } = await import("./capacity-test-support");

type Row = Record<string, unknown>;

/** A website's search reads its published pages and articles (D1027 part 3): each in the visitor's language, at its address. */

const run = Date.now().toString(36);
let storeId = "";

/** A page as savePage() stores it: one paragraph of words, and a row for members only that no search shows. */
const page = (slug: string, words: string, overrides: Partial<PageContent> = {}): PageContent => ({
  ...newPageContent(),
  title: `Title ${slug}`,
  slug,
  rows: [
    {
      id: "row-1",
      type: "row",
      layout: "1",
      columns: [{ id: "c-1", blocks: [{ id: "b-1", type: "richText", doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: words }] }] } }] }],
    },
    {
      id: "row-2",
      type: "row",
      layout: "1",
      visibility: { show: "signedIn" },
      columns: [{ id: "c-2", blocks: [{ id: "b-2", type: "richText", doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Secret members' word" }] }] } }] }],
    },
  ] as PageContent["rows"],
  ...overrides,
});

async function put(type: "page" | "article", content: PageContent, published = true): Promise<string> {
  const json = JSON.stringify(content);
  const [row] = await db().execute<Row>(sql`
    insert into commerce.pages (store_id, type, slug, draft, published, published_at, first_published_at)
    values (${storeId}::uuid, ${type}, ${content.slug}, ${json}::jsonb, ${published ? json : null}::jsonb, ${published ? sql`now()` : sql`null`}, ${published ? sql`now()` : sql`null`})
    returning id
  `);
  return String(row.id);
}

beforeAll(async () => {
  storeId = (await makeCapacityStore("site-search", run)).id;
  await db().execute(sql`delete from commerce.pages where store_id = ${storeId}::uuid`);
});

afterAll(async () => {
  await closeDb();
});

describe("a website's search of its pages and articles (D1027 part 3)", () => {
  it("reads each published page and article in a language, at its blog's address, without a blog's listing page or a members' row", async () => {
    const [{ id: mainBlog }] = await db().execute<Row>(sql`
      insert into commerce.blogs (store_id, handle, main, titles) values (${storeId}::uuid, 'blog', true, '{}'::jsonb)
      on conflict (store_id, handle) do update set main = true returning id
    `);
    const [other] = await db().execute<Row>(sql`
      insert into commerce.blogs (store_id, handle, main, titles, position) values (${storeId}::uuid, ${`news-${run}`}, false, '{}'::jsonb, 1) returning id
    `);
    const about = await put("page", page("about", "Opening hours are posted weekly.", { translations: { "nb-NO": { title: "Om oss" } }, markets: ["NO"] }));
    await put("page", page("draft", "Opening soon, not yet published."), false);
    const listing = await put("page", page("news", "Opening news listing."));
    await db().execute(sql`update commerce.blogs set listing_page_id = ${listing}::uuid where id = ${String(other.id)}::uuid`);
    const inMain = await put("article", page("hours", "New opening hours from January."));
    const inOther = await put("article", page("party", "An opening party.", { blogId: String(other.id) }));
    expect(mainBlog).toBeTruthy();

    const english = await siteSearchDocs(storeId, null);
    expect(english.map((doc) => [doc.id, doc.kind, doc.path, doc.title])).toEqual([
      [about, "page", "/about", "Title about"],
      // Articles newest first.
      [inOther, "article", `/blogs/news-${run}/party`, "Title party"],
      [inMain, "article", "/blog/hours", "Title hours"],
    ]);
    expect(english[0].markets).toEqual(["NO"]);
    expect(english.some((doc) => doc.text.includes("Secret"))).toBe(false);
    expect((await siteSearchDocs(storeId, "nb-NO"))[0].title).toBe("Om oss");

    expect(searchSiteDocs(english, "opening hours").map((hit) => hit.id)).toEqual([inMain, about]);
    expect(searchSiteDocs(english, "secret")).toEqual([]);
  });
});
