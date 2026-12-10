import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { newPageContent, type ContentGridBlock, type PageContent } from "@/lib/page-content";
import { newBlock } from "@/lib/page-rows";

import type { Account } from "./auth";
import type { PageResult } from "./pages";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {} }));

const pages = await import("./pages");
const seo = await import("./seo");
const nav = await import("./platform-navigation");

type Row = Record<string, unknown>;

const run = Date.now().toString(36);
let admin: Account;

/** One full-width row holding the given blocks. */
const oneRow = (blocks: unknown[]) => [
  { id: "row-1", type: "row", layout: "1", columns: [{ id: "column-1", blocks }] },
] as PageContent["rows"];

/** A page as the editor sends it, with one text block. */
const content = (slug: string, overrides: Partial<PageContent> = {}): PageContent => ({
  ...newPageContent(),
  title: `Page ${slug}`,
  slug,
  rows: oneRow([
    {
      id: "block-1",
      type: "richText",
      doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: `About ${slug}.` }] }] },
    },
  ]),
  ...overrides,
});

const saved = async (result: PageResult) => {
  if (!result.ok) throw new Error(result.problems.join(" "));
  return result.id;
};

beforeAll(async () => {
  const [row] = await db().execute<Row>(sql`
    insert into commerce.accounts (email, name, platform_admin) values (${`pages-${run}@example.com`}, 'Admin', true)
    returning id, email
  `);
  admin = { id: String(row.id), email: String(row.email), name: "Admin", platformAdmin: true };
});

afterAll(async () => {
  await db().execute(sql`delete from commerce.pages where slug like ${`%-${run}`}`);
  await db().execute(sql`delete from commerce.fonts where family = 'Lato' and css = '.kf-lato {}'`);
  await closeDb();
});

describe("fonts per component (D59)", () => {
  it("saves a page whose blocks use installed fonts, and refuses families outside Google Fonts", async () => {
    // Installed as `installFont` leaves it, so nothing is fetched from Google here.
    await db().execute(sql`
      insert into commerce.fonts (family, slug, category, css, bytes) values ('Lato', 'lato', 'sans-serif', '.kf-lato {}', 1)
      on conflict do nothing
    `);
    const block = (font: string) => ({
      id: "block-1",
      type: "heading",
      text: "Hello",
      level: 2,
      font,
    });
    const slug = `fonts-${run}`;
    await saved(await pages.savePage(admin, null, null, content(slug, { rows: oneRow([block("Lato")]) }), { publish: false }));
    expect(await pages.savePage(admin, null, null, content(`${slug}-2`, { rows: oneRow([block("Comic Sans MS")]) }), { publish: false })).toEqual({
      ok: false,
      problems: ["Comic Sans MS is not in Google Fonts."],
    });
  });
});

describe("saving and publishing", () => {
  it("keeps a Kaizena Flow page's texts in the site's other languages, and only those (D312 P4)", async () => {
    const slug = `norsk-${run}`;
    const id = await saved(
      await pages.savePage(
        admin,
        null,
        null,
        content(slug, { translations: { "nb-NO": { title: "Norsk side" }, "sv-SE": { title: "Svensk sida" } } }),
        { publish: true },
      ),
    );
    const found = await pages.findPublishedPage(null, slug);
    expect(found && "page" in found && found.page.content.translations).toEqual({ "nb-NO": { title: "Norsk side" } });
    expect((await pages.getPageForEdit(null, id))?.draft.translations).toEqual({ "nb-NO": { title: "Norsk side" } });
  });

  it("keeps a new draft off the site until it is published", async () => {
    const slug = `draft-${run}`;
    const id = await saved(await pages.savePage(admin, null, null, content(slug), { publish: false }));
    expect(await pages.findPublishedPage(null, slug)).toBeNull();
    expect((await pages.getPageForEdit(null, id))?.state).toBe("draft");

    await pages.savePage(admin, null, id, content(slug), { publish: true });
    const found = await pages.findPublishedPage(null, slug);
    expect(found && "page" in found && found.page.content.title).toBe(`Page ${slug}`);
    expect((await pages.getPageForEdit(null, id))?.state).toBe("published");
  });

  it("keeps what visitors see while the draft changes, until published again", async () => {
    const slug = `live-${run}`;
    const id = await saved(await pages.savePage(admin, null, null, content(slug), { publish: true }));
    await pages.savePage(admin, null, id, content(slug, { title: "New title" }), { publish: false });

    const found = await pages.findPublishedPage(null, slug);
    expect(found && "page" in found && found.page.content.title).toBe(`Page ${slug}`);
    const page = await pages.getPageForEdit(null, id);
    expect(page?.state).toBe("changed");
    expect(page?.draft.title).toBe("New title");
  });

  it("moves a live page's address only when published, and redirects the old one", async () => {
    const before = `before-${run}`;
    const after = `after-${run}`;
    const id = await saved(await pages.savePage(admin, null, null, content(before), { publish: true }));

    await pages.savePage(admin, null, id, content(after), { publish: false });
    expect(await pages.findPublishedPage(null, before)).toMatchObject({ page: { id } });
    expect(await pages.findPublishedPage(null, after)).toBeNull();

    await pages.savePage(admin, null, id, content(after), { publish: true });
    expect(await pages.findPublishedPage(null, after)).toMatchObject({ page: { id } });
    expect(await pages.findPublishedPage(null, before)).toEqual({ redirect: after });
  });

  it("gives a draft's new address to it at once while it is not published", async () => {
    const id = await saved(await pages.savePage(admin, null, null, content(`first-${run}`), { publish: false }));
    await pages.savePage(admin, null, id, content(`second-${run}`), { publish: false });
    expect((await pages.getPageForEdit(null, id))?.slug).toBe(`second-${run}`);
    // Nobody saw the first address, so it does not redirect.
    const [redirect] = await db().execute<Row>(sql`select 1 from commerce.page_redirects where slug = ${`first-${run}`}`);
    expect(redirect).toBeUndefined();
  });

  it("refuses an address another page has, and one Kaizena Flow uses", async () => {
    const slug = `taken-${run}`;
    await saved(await pages.savePage(admin, null, null, content(slug), { publish: false }));
    expect(await pages.savePage(admin, null, null, content(slug), { publish: false })).toEqual({
      ok: false,
      problems: [`Another page already has the address /${slug}. Choose another.`],
    });
    const reserved = await pages.savePage(admin, null, null, content("sign-up"), { publish: false });
    expect(reserved.ok).toBe(false);
  });

  it("refuses unsafe content", async () => {
    const result = await pages.savePage(
      admin,
      null,
      null,
      {
        ...content(`unsafe-${run}`),
        rows: oneRow([
          {
            id: "b",
            type: "richText",
            doc: {
              type: "doc",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "x", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }],
                },
              ],
            },
          },
        ]),
      },
      { publish: true },
    );
    expect(result.ok).toBe(false);
  });

  it("takes a page off the site and deletes it", async () => {
    const slug = `gone-${run}`;
    const id = await saved(await pages.savePage(admin, null, null, content(slug), { publish: true }));
    expect(await pages.unpublishPage(admin, null, id)).toEqual({ ok: true });
    expect(await pages.findPublishedPage(null, slug)).toBeNull();
    expect((await pages.getPageForEdit(null, id))?.state).toBe("draft");

    expect(await pages.deletePage(admin, null, id)).toBe(true);
    expect(await pages.getPageForEdit(null, id)).toBeNull();
    const [log] = await db().execute<Row>(sql`
      select action from commerce.audit_log where account_id = ${admin.id}::uuid order by id desc limit 1
    `);
    expect(log.action).toBe("platform.page_deleted");
  });
});

describe("search engines, AI assistants and menus", () => {
  it("lists pages in the sitemap and llms.txt as each allows, and closes them to AI crawlers when asked", async () => {
    const open = `open-${run}`;
    const hidden = `hidden-${run}`;
    await pages.savePage(admin, null, null, content(open), { publish: true });
    await pages.savePage(admin, null, null, content(hidden, { searchEngines: false, aiAssistants: false }), { publish: true });

    const sitemap = await seo.platformSitemap();
    expect(sitemap).toContain(`/${open}</loc>`);
    expect(sitemap).not.toContain(`/${hidden}<`);

    const llms = await seo.platformLlms();
    expect(llms).toContain(`[Page ${open}](`);
    expect(llms).toContain(`About ${open}.`);
    expect(llms).not.toContain(hidden);

    const robots = await seo.siteRobots();
    expect(robots).toMatch(new RegExp(`User-agent: GPTBot[^]*?Disallow: /${hidden}\\$`));
    expect(robots).toMatch(new RegExp(`User-agent: Claude-User[^]*?Disallow: /${hidden}\\$`));
    expect(robots).not.toContain(`Disallow: /${open}`);
  });

  it("links menus to pages by id, so a link follows its page and waits until it is published (D85)", async () => {
    const menus = await import("./menus");
    const id = await saved(await pages.savePage(admin, null, null, content(`menu-${run}`), { publish: false }));
    const menu = await menus.savePlatformMenu(admin, null, {
      name: `Kaizena Flow ${run}`,
      items: [
        { label: {}, link: { kind: "page", pageId: id }, depth: 0 },
        { label: { en: "Docs" }, link: { kind: "url", url: "https://example.com" }, depth: 1 },
      ],
    });
    if (!menu.ok) throw new Error(menu.problems.join(" "));
    const original = await nav.getPlatformNavigationForEdit();
    const business = { legalName: "Kaizena Flow AS", organisationNumber: "123 456 789", postalAddress: "Oslo", contactEmail: "hei@example.com" };
    try {
      expect(await nav.savePlatformNavigation(admin, { logo: null, headerMenuId: menu.id, business })).toEqual({ ok: true });
      let chrome = await nav.getPlatformChrome();
      expect(chrome.business.legalName).toBe("Kaizena Flow AS");
      expect(chrome.headerMenuId).toBe(menu.id);
      expect(chrome.menus.find((m) => m.id === menu.id)?.items).toHaveLength(2);
      expect(chrome.pages.has(id)).toBe(false);

      await pages.savePage(admin, null, id, content(`menu-moved-${run}`), { publish: true });
      chrome = await nav.getPlatformChrome();
      expect(chrome.pages.get(id)).toMatchObject({ slug: `menu-moved-${run}`, title: `Page menu-moved-${run}` });

      expect(
        await menus.savePlatformMenu(admin, menu.id, {
          name: `Kaizena Flow ${run}`,
          items: [{ label: {}, link: { kind: "page", pageId: "00000000-0000-4000-8000-000000000000" }, depth: 0 }],
        }),
      ).toEqual({ ok: false, problems: ["A link goes to a page that no longer exists. Choose another."] });
    } finally {
      await nav.savePlatformNavigation(admin, { ...original.navigation, ...original, business: original.business });
      await menus.deleteMenu(admin.id, null, menu.id);
    }
  });
});

describe("a store's pages (D53)", () => {
  let storeId: string;
  const savedParts = import("./saved-parts");

  beforeAll(async () => {
    const [row] = await db().execute<Row>(sql`
      insert into commerce.stores (slug, name) values (${`pages-${run}`}, 'Pages store') returning id
    `);
    storeId = String(row.id);
  });

  afterAll(async () => {
    await db().execute(sql`delete from commerce.pages where store_id = ${storeId}::uuid`);
    await db().execute(sql`delete from commerce.saved_parts where store_id = ${storeId}::uuid`);
  });

  it("keeps a store's pages its own, with its own addresses", async () => {
    const slug = `help-${run}`;
    const own = await saved(await pages.savePage(admin, storeId, null, content(slug), { publish: true }));
    // Kaizen can use the same address; neither sees the other's page.
    const kaizen = await saved(await pages.savePage(admin, null, null, content(slug), { publish: true }));
    expect((await pages.listPages(storeId)).map((p) => p.id)).toEqual([own]);
    expect((await pages.listPages(null)).map((p) => p.id)).not.toContain(own);
    expect(await pages.getPageForEdit(null, own)).toBeNull();
    expect(await pages.findPublishedPage(storeId, slug)).toMatchObject({ page: { id: own } });
    expect(await pages.findPublishedPage(null, slug)).toMatchObject({ page: { id: kaizen } });
    expect(await pages.unpublishPage(admin, null, own)).toMatchObject({ ok: false });
    expect(await pages.deletePage(admin, null, own)).toBe(false);
  });

  it("refuses the store's own routes as addresses, but not Kaizena Flow's", async () => {
    expect(await pages.savePage(admin, storeId, null, content("cart"), { publish: false })).toEqual({
      ok: false,
      problems: ["The address cart is used by the store itself. Choose another."],
    });
    expect((await pages.savePage(admin, storeId, null, content(`sign-up-${run}`), { publish: false })).ok).toBe(true);
    expect((await pages.savePage(admin, storeId, null, content("support"), { publish: false })).ok).toBe(true);
  });

  it("shows only the store's own products in its grids", async () => {
    const grid = (source: Record<string, unknown>) =>
      content(`grid-${run}`, {
        rows: oneRow([{ ...newBlock("contentGrid", () => "g1"), source }]),
      });
    expect(await pages.savePage(admin, storeId, null, grid({ type: "products", storeId: "00000000-0000-4000-8000-000000000000" }), { publish: false })).toEqual({
      ok: false,
      problems: ["A content grid on a store's page shows that store's own products."],
    });
    expect((await pages.savePage(admin, storeId, null, grid({ type: "products" }), { publish: false })).ok).toBe(true);
    // Kaizen's pages name the store and market.
    expect(await pages.savePage(admin, null, null, grid({ type: "products" }), { publish: false })).toEqual({
      ok: false,
      problems: ["Choose the store and market for each content grid of products."],
    });
  });

  it("keeps saved parts apart", async () => {
    const parts = await savedParts;
    const block = { kind: "block", name: `Own ${run}`, content: newBlock("heading", () => "h1") };
    const result = await parts.createSavedPart(admin, storeId, block);
    if (!result.ok) throw new Error(result.problems.join(" "));
    expect((await parts.listSavedParts(storeId)).map((p) => p.id)).toEqual([result.id]);
    expect((await parts.listSavedParts(null)).map((p) => p.id)).not.toContain(result.id);
    expect(await parts.updateSavedPart(admin, null, result.id, { ...block, name: "Taken" })).toMatchObject({ ok: false });
  });
});

describe("how far a publish reaches (bloat review step 2.14)", () => {
  let storeId: string;
  let category: string;

  beforeAll(async () => {
    const [row] = await db().execute<Row>(sql`
      insert into commerce.stores (slug, name) values (${`reach-${run}`}, 'Reach store') returning id
    `);
    storeId = String(row.id);
    const [term] = await db().execute<Row>(sql`
      insert into commerce.terms (store_id, content_type, kind, name, slug) values (${storeId}::uuid, 'page', 'category', 'Help', 'help') returning id
    `);
    category = String(term.id);
  });

  afterAll(async () => {
    await db().execute(sql`delete from commerce.pages where store_id = ${storeId}::uuid`);
  });

  const words = (text: string) =>
    oneRow([{ id: "block-1", type: "richText", doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] } }]);
  /** A page with its own excerpt, so the words of its body are its own. */
  const page = (slug: string, overrides: Partial<PageContent> = {}) => content(slug, { excerpt: "Who we are.", ...overrides });
  const scopeOf = (result: PageResult) => (result.ok ? result.scope : `refused: ${result.problems.join(" ")}`);

  it("reaches the site on a first publish, a list fact's change or a timed modal, and only the page on a change of its words", async () => {
    const slug = `about-${run}`;
    const first = await pages.savePage(admin, storeId, null, page(slug), { publish: true });
    expect(scopeOf(first)).toBe("site");
    const id = await saved(first);
    const publish = async (overrides: Partial<PageContent>) => scopeOf(await pages.savePage(admin, storeId, id, page(slug, overrides), { publish: true }));

    expect(await publish({ rows: words("We make mugs by hand, in Bergen.") })).toBe("page");
    expect(await publish({ rows: words("We make mugs by hand, in Bergen."), title: "About us" })).toBe("site");
    expect(await publish({ title: "About us", thumbnail: { url: "https://example.com/a.jpg", alt: "", width: 800, height: 600 } })).toBe("site");
    expect(await publish({ title: "About us", thumbnail: { url: "https://example.com/a.jpg", alt: "", width: 800, height: 600 }, categories: [category] })).toBe("site");
    const timed = {
      id: "row-2",
      type: "row",
      layout: "1",
      modal: { key: "join", triggers: { timer: { seconds: 5 } }, frequency: "session", size: "md" },
      columns: [{ id: "column-2", blocks: [] }],
    } as unknown as PageContent["rows"][number];
    const before = { title: "About us", thumbnail: { url: "https://example.com/a.jpg", alt: "", width: 800, height: 600 }, categories: [category] };
    expect(await publish({ ...before, rows: [...words("About."), timed] })).toBe("site");
    expect(await publish({ ...before, rows: [...words("About."), timed], slug: `about-us-${run}` })).toBe("site");
    // A draft's save reaches nothing: it has no scope.
    expect(await pages.savePage(admin, storeId, id, page(`about-us-${run}`, { ...before, title: "Draft" }), { publish: false })).toEqual({ ok: true, id });
  });

  it("reaches the site from a page while a grid of pages ordered by date is published, and not with a grid by title", async () => {
    const slug = `ordered-${run}`;
    const id = await saved(await pages.savePage(admin, storeId, null, page(slug), { publish: true }));
    const publish = async (text: string) => scopeOf(await pages.savePage(admin, storeId, id, page(slug, { rows: words(text) }), { publish: true }));
    expect(await publish("One.")).toBe("page");

    const grid = (sort: string) => content(`grid-${run}`, { rows: oneRow([{ ...newBlock("contentGrid", () => "g1"), source: { type: "pages" }, sort }]) });
    const gridId = await saved(await pages.savePage(admin, storeId, null, grid("title"), { publish: true }));
    expect(await publish("Two.")).toBe("page");
    await saved(await pages.savePage(admin, storeId, gridId, grid("newest"), { publish: true }));
    expect(await publish("Three.")).toBe("site");
    await saved(await pages.savePage(admin, storeId, gridId, grid("oldest"), { publish: true }));
    expect(await publish("Four.")).toBe("site");
    // An article's grid orders by the first publishing, which a publish does not change.
    await saved(await pages.savePage(admin, storeId, gridId, { ...grid("newest"), rows: oneRow([{ ...newBlock("contentGrid", () => "g1"), source: { type: "articles" } }]) }, { publish: true }));
    expect(await publish("Five.")).toBe("page");
    await pages.unpublishPage(admin, storeId, gridId);
  });
});

describe("a store's front page and menu links (D54)", () => {
  let storeId: string;
  let otherId: string;
  const slug = `front-${run}`;
  const stores = import("./stores");
  const menus = import("./menus");

  beforeAll(async () => {
    const insert = async (name: string) => {
      const [row] = await db().execute<Row>(sql`
        insert into commerce.stores (slug, name) values (${`${name}-${run}`}, ${name}) returning id
      `);
      return String(row.id);
    };
    storeId = await insert("front");
    otherId = await insert("front-other");
  });

  afterAll(async () => {
    await db().execute(sql`delete from commerce.pages where store_id in (${storeId}::uuid, ${otherId}::uuid)`);
  });

  it("shows only one of the store's own published pages as its front page", async () => {
    const draft = await saved(await pages.savePage(admin, storeId, null, content(`draft-${run}`), { publish: false }));
    const theirs = await saved(await pages.savePage(admin, otherId, null, content(slug), { publish: true }));
    const own = await saved(await pages.savePage(admin, storeId, null, content(slug), { publish: true }));
    expect(await pages.setFrontPage(admin, storeId, draft)).toEqual({
      ok: false,
      problems: ["Publish the page before making it the front page."],
    });
    expect(await pages.setFrontPage(admin, storeId, theirs)).toEqual({ ok: false, problems: ["That page no longer exists."] });
    expect(await pages.setFrontPage(admin, storeId, own)).toEqual({ ok: true });
    expect((await (await stores).getStore(`front-${run}`))?.frontPageId).toBe(own);
    // Deleting it gives the store its product list back.
    await pages.deletePage(admin, storeId, own);
    expect((await (await stores).getStore(`front-${run}`))?.frontPageId).toBeNull();
  });

  it("leaves a redirect from every address a deleted published page had, and takes its links out of the menus (PSI DATA-06)", async () => {
    const page = await saved(await pages.savePage(admin, storeId, null, content(`gone-old-${run}`), { publish: true }));
    // A new address for the published page keeps the old one as a page redirect (D42), which goes with the page.
    await saved(await pages.savePage(admin, storeId, page, content(`gone-${run}`), { publish: true }));
    const draft = await saved(await pages.savePage(admin, storeId, null, content(`gone-draft-${run}`), { publish: false }));
    const items = [
      { label: { "nb-NO": "Borte" }, link: { kind: "page", slug: `gone-${run}` }, depth: 0 },
      { label: { "nb-NO": "Under" }, link: { kind: "url", url: "https://example.com" }, depth: 1 },
      { label: { "nb-NO": "Hjem" }, link: { kind: "home" }, depth: 0 },
    ];
    const [menu] = await db().execute<Row>(sql`insert into commerce.menus (store_id, name, items) values (${storeId}::uuid, ${`Gone ${run}`}, ${JSON.stringify(items)}::jsonb) returning id`);

    expect(await pages.deletePage(admin, storeId, page)).toBe(true);
    const redirects = await db().execute<Row>(sql`select source, target, kind from commerce.redirects where store_id = ${storeId}::uuid and source like ${`/gone%${run}`} order by source`);
    expect(redirects).toEqual([
      { source: `/gone-${run}`, target: "/", kind: "manual" },
      { source: `/gone-old-${run}`, target: "/", kind: "manual" },
    ]);
    const [kept] = await db().execute<Row>(sql`select items from commerce.menus where id = ${String(menu.id)}::uuid`);
    expect((kept.items as { label: Record<string, string>; depth: number }[]).map((item) => [item.label["nb-NO"], item.depth])).toEqual([
      ["Under", 0],
      ["Hjem", 0],
    ]);

    // A draft never had an address: it leaves no redirect.
    expect(await pages.deletePage(admin, storeId, draft)).toBe(true);
    expect(await db().execute<Row>(sql`select 1 from commerce.redirects where store_id = ${storeId}::uuid and source = ${`/gone-draft-${run}`}`)).toHaveLength(0);
    await db().execute(sql`delete from commerce.redirects where store_id = ${storeId}::uuid`);
    await db().execute(sql`delete from commerce.menus where id = ${String(menu.id)}::uuid`);
  });

  it("makes a published page of the store's own its All products page, never the front page too (D83)", async () => {
    const draft = await saved(await pages.savePage(admin, storeId, null, content(`all-draft-${run}`), { publish: false }));
    const theirs = await saved(await pages.savePage(admin, otherId, null, content(`all-theirs-${run}`), { publish: true }));
    const own = await saved(await pages.savePage(admin, storeId, null, content(`all-${run}`), { publish: true }));
    const front = await saved(await pages.savePage(admin, storeId, null, content(`all-front-${run}`), { publish: true }));
    expect(await pages.setProductsPage(admin, storeId, draft)).toEqual({
      ok: false,
      problems: ["Publish the page before making it the All products page."],
    });
    expect(await pages.setProductsPage(admin, storeId, theirs)).toEqual({ ok: false, problems: ["That page no longer exists."] });
    expect(await pages.setFrontPage(admin, storeId, front)).toEqual({ ok: true });
    expect((await pages.setProductsPage(admin, storeId, front)).ok).toBe(false);
    expect(await pages.setProductsPage(admin, storeId, own)).toEqual({ ok: true });
    expect((await pages.setFrontPage(admin, storeId, own)).ok).toBe(false);

    const store = (await (await stores).getStore(`front-${run}`))!;
    expect(store.productsPageId).toBe(own);
    expect((await pages.productsPageOf(store))?.slug).toBe(`all-${run}`);
    // Unpublished, the store shows its standard list.
    await pages.unpublishPage(admin, storeId, own);
    expect(await pages.productsPageOf(store)).toBeNull();
    await pages.setFrontPage(admin, storeId, null);
    await pages.setProductsPage(admin, storeId, null);
  });

  it("names pages for menus under their addresses now and before, and checks menu links", async () => {
    const id = await saved(await pages.savePage(admin, storeId, null, content(`about-${run}`), { publish: true }));
    await saved(await pages.savePage(admin, storeId, id, content(`about-us-${run}`, { title: "About us" }), { publish: true }));
    const names = new Map(await pages.publishedPageNames(storeId));
    expect(names.get(`about-${run}`)).toEqual({ slug: `about-us-${run}`, title: "About us" });
    expect(names.get(`about-us-${run}`)).toEqual({ slug: `about-us-${run}`, title: "About us" });
    expect(new Map(await pages.publishedPageNames(otherId)).has(`about-${run}`)).toBe(false);

    const store = (await (await stores).getStore(`front-${run}`))!;
    const member = { account: admin, store, role: "owner" as const };
    const menu = (pageSlug: string) => ({ name: `Menu ${pageSlug}`, items: [{ label: {}, link: { kind: "page", slug: pageSlug }, depth: 0 }] });
    expect((await (await menus).saveStoreMenu(member, null, menu(`about-${run}`))).ok).toBe(true);
    // Another store's page is not one of this store's.
    expect(await (await menus).saveStoreMenu(member, null, menu(slug))).toEqual({
      ok: false,
      problems: ["A link goes to a page that no longer exists. Choose another."],
    });
  });
});

describe("a store's page in its languages (D55)", () => {
  let storeId: string;
  const grid = import("./content-grid");

  beforeAll(async () => {
    const [row] = await db().execute<Row>(sql`
      insert into commerce.stores (slug, name, country) values (${`lang-${run}`}, 'Languages', 'SE') returning id
    `);
    storeId = String(row.id);
    await db().execute(sql`
      insert into commerce.markets (store_id, code, currency, default_locale, locales, active)
      select ${storeId}::uuid, code, currency, default_locale, locales, true
      from commerce.countries where code in ('NO', 'SE')
    `);
  });

  afterAll(async () => {
    await db().execute(sql`delete from commerce.pages where store_id = ${storeId}::uuid`);
  });

  it("keeps texts in the store's other languages only, its own country's being the main one", async () => {
    expect((await pages.ownerLanguages(storeId)).map((l) => l.locale)).toEqual(["sv-SE", "nb-NO"]);
    expect((await pages.ownerLanguages(null)).map((l) => l.locale)).toEqual(["en", "nb-NO"]); // Kaizena Flow's: English, then its other languages (D312 P4).
    const input = content(`lang-${run}`, {
      title: "Om oss",
      translations: {
        "nb-NO": { title: "Hvem vi er", "block.block-1.doc": { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hei." }] }] } },
        // The main language, and one the store does not sell in, are not kept.
        "sv-SE": { title: "Vilka vi är" },
        "fi-FI": { title: "Keitä olemme" },
      },
    });
    const id = await saved(await pages.savePage(admin, storeId, null, input, { publish: true }));
    const page = await pages.getPageForEdit(storeId, id);
    expect(Object.keys(page?.draft.translations ?? {})).toEqual(["nb-NO"]);
    expect(page?.draft.translations?.["nb-NO"].title).toBe("Hvem vi er");

    // Menus and grids read the page in the market's language, else the main one.
    expect(new Map(await pages.publishedPageNames(storeId, "nb-NO")).get(`lang-${run}`)?.title).toBe("Hvem vi er");
    expect(new Map(await pages.publishedPageNames(storeId, "sv-SE")).get(`lang-${run}`)?.title).toBe("Om oss");
    const block = { ...newBlock("contentGrid", () => "g"), source: { type: "pages" } } as ContentGridBlock;
    const { gridData } = await grid;
    expect((await gridData(block, { pageId: null, owner: storeId, market: "NO" })).items.map((i) => i.title)).toEqual(["Hvem vi er"]);
    expect((await gridData(block, { pageId: null, owner: storeId, market: "SE" })).items.map((i) => i.title)).toEqual(["Om oss"]);

    // Kaizena Flow's pages keep their texts in its own languages (Norwegian, D312 P4), never a store's others (Swedish).
    const kaizen = await saved(await pages.savePage(admin, null, null, { ...input, slug: `lang-kaizen-${run}` }, { publish: false }));
    expect(Object.keys((await pages.getPageForEdit(null, kaizen))?.draft.translations ?? {})).toEqual(["nb-NO"]);
  });
});

describe("articles (D57)", () => {
  const article = (slug: string, overrides: Partial<PageContent> = {}) => content(slug, { title: `Article ${slug}`, ...overrides });

  it("keeps articles apart from pages, with their own addresses, author and first date", async () => {
    const slug = `news-${run}`;
    const page = await saved(await pages.savePage(admin, null, null, content(slug, { author: "Kari" }), { publish: true }));
    const id = await saved(await pages.savePage(admin, null, null, article(slug, { author: "Kari" }), { publish: true, type: "article" }));
    // Pages have no author; articles keep theirs.
    expect((await pages.getPageForEdit(null, page))?.draft.author).toBeUndefined();
    expect((await pages.getPageForEdit(null, id, "article"))?.draft.author).toBe("Kari");
    // Each is found only as what it is.
    expect(await pages.getPageForEdit(null, id)).toBeNull();
    expect(await pages.findPublishedPage(null, slug, "article")).toMatchObject({ page: { id } });
    expect(await pages.findPublishedPage(null, slug)).toMatchObject({ page: { id: page } });
    expect((await pages.listPublishedPages(null)).map((p) => p.id)).not.toContain(id);
    expect((await pages.listPublishedPages(null, "article")).map((p) => p.id)).toContain(id);
    expect(await pages.unpublishPage(admin, null, id)).toMatchObject({ ok: false });

    // Published again under a new address: the first date stays, the old address redirects.
    const first = (await pages.findPublishedPage(null, slug, "article")) as { page: { firstPublishedAt: string } };
    await saved(await pages.savePage(admin, null, id, article(`${slug}-2`), { publish: true, type: "article" }));
    expect(await pages.findPublishedPage(null, slug, "article")).toEqual({ redirect: `${slug}-2` });
    const again = (await pages.findPublishedPage(null, `${slug}-2`, "article")) as { page: { firstPublishedAt: string; publishedAt: string } };
    expect(again.page.firstPublishedAt).toBe(first.page.firstPublishedAt);
    expect(again.page.publishedAt >= again.page.firstPublishedAt).toBe(true);
    // The page at the old address is untouched.
    expect(await pages.findPublishedPage(null, slug)).toMatchObject({ page: { id: page } });

    expect(await pages.savePage(admin, null, null, article("category"), { publish: false, type: "article" })).toEqual({
      ok: false,
      problems: ["The address blog/category is used by the blog itself. Choose another."],
    });
    expect(await pages.savePage(admin, null, null, article(`${slug}-2`), { publish: false, type: "article" })).toEqual({
      ok: false,
      problems: [`Another article already has the address blog/${slug}-2. Choose another.`],
    });
  });
});

describe("one page and the index of the published pages (step 0.24)", () => {
  let storeId: string;
  let otherStoreId: string;

  beforeAll(async () => {
    const [row] = await db().execute<Row>(sql`insert into commerce.stores (slug, name) values (${`index-${run}`}, 'Index store') returning id`);
    storeId = String(row.id);
    const [other] = await db().execute<Row>(sql`insert into commerce.stores (slug, name) values (${`index-other-${run}`}, 'Other store') returning id`);
    otherStoreId = String(other.id);
  });

  afterAll(async () => {
    await db().execute(sql`delete from commerce.pages where store_id in (${storeId}::uuid, ${otherStoreId}::uuid)`);
  });

  /** Three published pages (the second translated, the third with no translations key in its JSON), and a draft. */
  const seed = async (owner: string | null, tag: string) => {
    const first = await saved(await pages.savePage(admin, owner, null, content(`one-${tag}-${run}`, { aiAssistants: true, searchEngines: false }), { publish: true }));
    const second = await saved(await pages.savePage(admin, owner, null, content(`two-${tag}-${run}`, { aiAssistants: false, searchEngines: true }), { publish: true }));
    const third = await saved(await pages.savePage(admin, owner, null, content(`three-${tag}-${run}`), { publish: true }));
    const draft = await saved(await pages.savePage(admin, owner, null, content(`draft-${tag}-${run}`), { publish: false }));
    await db().execute(sql`
      update commerce.pages set published = jsonb_set(published, '{translations}', '{"nb-NO": {"title": "Om oss"}, "sv-SE": {"title": ""}}'::jsonb)
      where id = ${second}::uuid
    `);
    await db().execute(sql`update commerce.pages set published = published - 'translations' where id = ${third}::uuid`);
    return { first, second, third, draft };
  };

  const check = async (owner: string | null, tag: string, otherOwner: string | null) => {
    const ids = await seed(owner, tag);
    const ours = (p: { slug: string }) => p.slug.endsWith(`-${tag}-${run}`) && !p.slug.startsWith("draft");
    const list = (await pages.listPublishedPages(owner)).filter(ours);
    const index = (await pages.publishedPageIndex(owner)).filter(ours);
    expect(list.map((p) => p.id)).toEqual([ids.first, ids.second, ids.third]);
    expect(index.map((p) => [p.id, p.slug])).toEqual(list.map((p) => [p.id, p.slug]));
    for (const entry of index) {
      const page = list.find((p) => p.id === entry.id)!;
      expect(entry.title).toBe(page.content.title);
      expect(entry.aiAssistants).toBe(page.content.aiAssistants);
      expect(entry.searchEngines).toBe(page.content.searchEngines);
      expect(entry.blogId).toBe(page.content.blogId ?? null);
      expect(entry.publishedAt).toBe(page.publishedAt);
      expect(entry.firstPublishedAt).toBe(page.firstPublishedAt);
      expect(entry).not.toHaveProperty("content");
    }
    expect(index.find((p) => p.id === ids.second)!.titles).toEqual({ "nb-NO": "Om oss" });
    expect(index.find((p) => p.id === ids.third)!.titles).toEqual({});
    for (const page of list) expect(await pages.publishedPageById(owner, page.id)).toEqual(page);
    expect(await pages.publishedPageById(owner, ids.draft)).toBeNull();
    expect(await pages.publishedPageById(otherOwner, ids.first)).toBeNull();
    expect(await pages.publishedPageById(owner, ids.first, "article")).toBeNull();
    expect(await pages.publishedPageById(owner, "not-a-uuid")).toBeNull();
    expect((await pages.publishedPageIndex(owner)).map((p) => p.id)).not.toContain(ids.draft);
  };

  it("reads a store's one page and its index the way the list does", async () => {
    await check(storeId, "store", otherStoreId);
  });

  it("does the same for Kaizena Flow's own pages (the null owner)", async () => {
    await check(null, "own", storeId);
  });
});

describe("titles and the modal flag come from columns (bloat review step 2.16)", () => {
  let storeId: string;
  const modals = import("./page-modals");

  beforeAll(async () => {
    const [row] = await db().execute<Row>(sql`
      insert into commerce.stores (slug, name, country) values (${`cols-${run}`}, 'Columns store', 'SE') returning id
    `);
    storeId = String(row.id);
    // Norwegian is one of the store's other languages, so a page's Norwegian title is kept.
    await db().execute(sql`
      insert into commerce.markets (store_id, code, currency, default_locale, locales, active)
      select ${storeId}::uuid, code, currency, default_locale, locales, true
      from commerce.countries where code in ('NO', 'SE')
    `);
  });

  afterAll(async () => {
    await db().execute(sql`delete from commerce.page_redirects where store_id = ${storeId}::uuid`);
    await db().execute(sql`delete from commerce.pages where store_id = ${storeId}::uuid`);
  });

  /** A row that opens a modal by itself on a timer, shown at the given frequency. */
  const timedModal = (frequency: "days" | "always") => ({
    id: "row-m",
    type: "row",
    layout: "1",
    columns: [{ id: "column-m", blocks: [] }],
    modal: { key: "m", size: "md", triggers: { timer: { seconds: 5 } }, frequency, days: 7 },
  });

  it("names pages in the shopper's language, else their own title", async () => {
    await saved(
      await pages.savePage(admin, storeId, null, content(`about-${run}`, { title: "About", translations: { "nb-NO": { title: "Om oss" } } }), { publish: true }),
    );
    await saved(await pages.savePage(admin, storeId, null, content(`plain-${run}`, { title: "Plain" }), { publish: true }));
    const nb = new Map(await pages.publishedPageNames(storeId, "nb-NO"));
    expect(nb.get(`about-${run}`)?.title).toBe("Om oss");
    expect(nb.get(`plain-${run}`)?.title).toBe("Plain");
    expect(new Map(await pages.publishedPageNames(storeId, null)).get(`about-${run}`)?.title).toBe("About");
  });

  it("knows whether a site has a modal that remembers a close, as pages are published and taken off", async () => {
    const { usesRememberedModals } = await modals;
    expect(await usesRememberedModals(storeId)).toBe(false);
    const id = await saved(
      await pages.savePage(admin, storeId, null, content(`modal-${run}`, { rows: [...oneRow([]), timedModal("days")] as PageContent["rows"] }), { publish: true }),
    );
    expect(await usesRememberedModals(storeId)).toBe(true);
    await pages.unpublishPage(admin, storeId, id);
    expect(await usesRememberedModals(storeId)).toBe(false);
  });

  it("explains neither statement as reading a page document", async () => {
    const { modalsQuery } = await modals;
    const { PgDialect } = await import("drizzle-orm/pg-core");
    const dialect = new PgDialect();
    for (const statement of [pages.namesQuery(storeId, "nb-NO", "page"), modalsQuery(storeId)]) {
      const { sql: text, params } = dialect.sqlToQuery(statement);
      const plan = await explain(text, params);
      // Neither statement digs in a page document: no JSON operator or function on published or draft. (A nested loop's inner index
      // scan lists every column of the row in its Output line whatever is read, so the bare words are not tested.)
      for (const line of plan.split("\n")) {
        expect(line).not.toMatch(/jsonb_path_exists|page_titles\(|\b(published|draft)\b(?!_)\s*(->|#>|\))/);
      }
      expect(plan).toMatch(/published_title|remembered_modal/);
    }
  });
});

describe("the Pages list's summaries (bloat review step 2.17)", () => {
  let storeId: string;
  const ids: Record<string, string> = {};
  const slugOf = (name: string) => `${name}-${run}`;
  const picture = (name: string) => ({ url: `https://example.com/${name}.jpg`, width: 800, height: 600, alt: "" });

  beforeAll(async () => {
    const { atelierAboutPage, ATELIER_PACK } = await import("@/lib/signature/atelier");
    const [row] = await db().execute<Row>(sql`insert into commerce.stores (slug, name) values (${`list-${run}`}, 'List store') returning id`);
    storeId = String(row.id);
    // The stored documents, as written (newest change first in the list): a draft, a published page, one changed since, one whose two
    // copies differ only by a default the schema fills (tags), one of a signature theme's pages, and a draft that is not page content.
    const signature = { ...atelierAboutPage(ATELIER_PACK, () => null), slug: slugOf("sig") };
    const withoutTags = (page: PageContent) => Object.fromEntries(Object.entries(page).filter(([key]) => key !== "tags"));
    const fixtures: [string, unknown, unknown, number][] = [
      ["draft", content(slugOf("draft"), { thumbnail: picture("draft") }), null, 6],
      ["live", content(slugOf("live"), { searchEngines: false }), content(slugOf("live"), { searchEngines: false }), 5],
      ["changed", content(slugOf("changed"), { title: "Changed title", aiAssistants: false, thumbnail: picture("new") }), content(slugOf("changed")), 4],
      ["defaults", content(slugOf("defaults")), withoutTags(content(slugOf("defaults"))), 3],
      ["sig", signature, signature, 2],
      ["oops", { oops: 1 }, null, 1],
    ];
    for (const [name, draft, published, minutes] of fixtures) {
      const [page] = await db().execute<Row>(sql`
        insert into commerce.pages (store_id, type, slug, draft, published, published_at, first_published_at, updated_at)
        values (${storeId}::uuid, 'page', ${slugOf(name)}, ${JSON.stringify(draft)}::jsonb, ${published === null ? null : JSON.stringify(published)}::jsonb,
          ${published === null ? null : "2026-11-01T10:00:00Z"}::timestamptz, ${published === null ? null : "2026-11-01T10:00:00Z"}::timestamptz,
          now() - make_interval(mins => ${minutes}))
        returning id
      `);
      ids[name] = String(page.id);
    }
  });

  afterAll(async () => {
    await db().execute(sql`delete from commerce.pages where store_id = ${storeId}::uuid`);
  });

  it("gives each page's title, address, state, flags and picture as the parsed documents say", async () => {
    const list = await pages.listPages(storeId);
    expect(list.map(({ id, title, slug, state, searchEngines, aiAssistants, thumbnail }) => ({ id, title, slug, state, searchEngines, aiAssistants, thumbnail }))).toEqual([
      { id: ids.oops, title: slugOf("oops"), slug: slugOf("oops"), state: "draft", searchEngines: true, aiAssistants: true, thumbnail: null },
      { id: ids.sig, title: "About us", slug: slugOf("sig"), state: "published", searchEngines: true, aiAssistants: true, thumbnail: null },
      { id: ids.defaults, title: `Page ${slugOf("defaults")}`, slug: slugOf("defaults"), state: "published", searchEngines: true, aiAssistants: true, thumbnail: null },
      { id: ids.changed, title: "Changed title", slug: slugOf("changed"), state: "changed", searchEngines: true, aiAssistants: true, thumbnail: "https://example.com/new.jpg" },
      { id: ids.live, title: `Page ${slugOf("live")}`, slug: slugOf("live"), state: "published", searchEngines: false, aiAssistants: true, thumbnail: null },
      { id: ids.draft, title: `Page ${slugOf("draft")}`, slug: slugOf("draft"), state: "draft", searchEngines: true, aiAssistants: true, thumbnail: "https://example.com/draft.jpg" },
    ]);
    expect(list.find((page) => page.id === ids.live)?.publishedAt).toBe("2026-11-01T10:00:00.000Z");
  });

  it("gives the pickers the same ids, addresses and titles, and pages of a given size with the count", async () => {
    const list = await pages.listPages(storeId);
    expect((await pages.pageTitles(storeId)).map(({ id, slug, title }) => ({ id, slug, title }))).toEqual(list.map(({ id, slug, title }) => ({ id, slug, title })));
    expect((await pages.listPages(storeId, "page", { limit: 2 })).map((page) => page.id)).toEqual([ids.oops, ids.sig]);
    expect((await pages.listPages(storeId, "page", { limit: 2, offset: 2 })).map((page) => page.id)).toEqual([ids.defaults, ids.changed]);
    expect(await pages.countPages(storeId)).toBe(6);
    expect(await pages.countPages(storeId, "article")).toBe(0);
  });

  it("sends one statement without a document when every page is a draft or the same as published", async () => {
    const { countStatements } = await import("@/db/statement-count");
    // Only the draft and the unchanged pages: the two whose copies differ as stored are moved to another kind for the count.
    await db().execute(sql`update commerce.pages set type = 'footer' where id in (${ids.changed}::uuid, ${ids.defaults}::uuid)`);
    try {
      const { result, statements, count } = await countStatements(() => pages.listPages(storeId));
      expect(result.map((page) => page.state)).toEqual(["draft", "published", "published", "draft"]);
      expect(count).toBe(1);
      const { selectsDocument } = await import("./page-documents-test-support");
      expect(selectsDocument(statements[0].text)).toBe(false);
    } finally {
      await db().execute(sql`update commerce.pages set type = 'page' where id in (${ids.changed}::uuid, ${ids.defaults}::uuid)`);
    }
  });
});

/** The plan text of a statement, with its parameters filled in as literals. */
async function explain(text: string, params: unknown[]): Promise<string> {
  const filled = text.replace(/\$(\d+)/g, (_, n: string) => `'${String(params[Number(n) - 1]).replace(/'/g, "''")}'`);
  const rows = await db().execute<Row>(sql.raw(`explain (verbose, format text) ${filled}`));
  return rows.map((r) => String(r["QUERY PLAN"])).join("\n");
}
