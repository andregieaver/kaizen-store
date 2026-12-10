import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { LEGAL_ROLES, LEGAL_ROLE_COPY } from "@/lib/legal-roles";
import { newPageContent } from "@/lib/page-content";
import { PLATFORM_LEGAL_SLUGS } from "@/lib/platform-legal-slugs";

import type { Account, Membership } from "./auth";
import { auditRows, makeAccount, makeStore, membershipOf, unique } from "./trust-fixtures";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
  headers: async () => new Headers(),
}));
vi.mock("next/server", () => ({ connection: async () => {}, after: () => {} }));

const pages = await import("./pages");
const ownerTools = await import("./owner-tools");
const platformRoles = await import("./platform-roles");
const { writePlatformLegalPages } = await import("./platform-legal");
const { getStore } = await import("./stores");

type Row = Record<string, unknown>;

/**
 * A legal page stays on the site while it holds its role (D950): `unpublishPage()` refuses a store's page that is one of its legal pages
 * (`LEGAL_ROLES`), which have no standard page to fall back to, and Kaizena Flow's own terms, privacy notice and data processing
 * agreement, also the house store's copies while kaizenaflow.com is served from it. The assistant is refused the same before it asks the
 * owner. A special page (D112) and Kaizena Flow's other places still go: the standard page shows until the page is published again.
 */

let store: Awaited<ReturnType<typeof makeStore>>;
let owner: Membership;
let admin: Account;

const body = (text: string) => [{ id: crypto.randomUUID(), type: "row" as const, layout: "1" as const, columns: [{ id: crypto.randomUUID(), blocks: [{ id: crypto.randomUUID(), type: "heading" as const, level: 1 as const, text }] }] }];

async function publish(on: string | null, title: string, slug = unique(title.toLowerCase().replace(/[^a-z]+/g, "-")), by: Account = owner.account) {
  const saved = await pages.savePage(by, on, null, { ...newPageContent(), title, slug, rows: body(title) }, { publish: true });
  if (!saved.ok) throw new Error(saved.problems.join(" "));
  return saved.id;
}

const live = async (id: string) => {
  const [row] = await db().execute<Row>(sql`select published_at is not null as live from commerce.pages where id = ${id}::uuid`);
  return Boolean(row?.live);
};
const toolContext = async () => ({ account: owner.account, store: (await getStore(store.slug))!, holder: { role: "owner" as const }, invalidate: () => {} });

beforeAll(async () => {
  store = await makeStore("held");
  owner = await membershipOf(store.slug, store.account, "owner");
  admin = await makeAccount("held-admin", { platformAdmin: true });
});

afterAll(async () => {
  await closeDb();
});

describe("a store's legal page", () => {
  it("stays on the site while it is the terms of sale, says why and where, and goes once another page has the role", async () => {
    const terms = await publish(store.id, "Terms");
    expect(await pages.setPageRole(owner.account, store.id, "terms", terms)).toEqual({ ok: true });

    const refused = await pages.unpublishPage(owner.account, store.id, terms);
    expect(refused).toEqual({
      ok: false,
      code: "legal_page",
      fixAt: "store_legal_pages",
      problems: ["This page is your terms of sale. Choose another page for it in Legal pages first, or publish a replacement."],
    });
    // Still on the site and in its place, so checkout keeps naming it; nothing is logged as taken off.
    expect(await live(terms)).toBe(true);
    expect((await getStore(store.slug))!.legalPages.terms).toBe(terms);
    expect((await auditRows(store.id, "store.page_unpublished")).filter((r) => r.target_id === terms)).toEqual([]);

    // The assistant is refused before it asks the owner, and when it runs.
    await expect(ownerTools.preflightOwnerTool(await toolContext(), "unpublish_page", { page: terms })).rejects.toThrow(/your terms of sale/);
    await expect(ownerTools.runOwnerTool(await toolContext(), "unpublish_page", { page: terms })).rejects.toThrow(/Legal pages/);
    expect(await live(terms)).toBe(true);

    // A replacement takes the role in Legal pages: the old page may go.
    const replacement = await publish(store.id, "New terms");
    expect(await pages.setPageRole(owner.account, store.id, "terms", replacement)).toEqual({ ok: true });
    expect(await pages.unpublishProblem(store.id, terms)).toBeNull();
    expect(await pages.unpublishPage(owner.account, store.id, terms)).toEqual({ ok: true });
    expect(await live(terms)).toBe(false);
    // And through the assistant, once its role is let go.
    expect(await pages.setPageRole(owner.account, store.id, "terms", null)).toEqual({ ok: true });
    await ownerTools.preflightOwnerTool(await toolContext(), "unpublish_page", { page: replacement });
    expect(await ownerTools.runOwnerTool(await toolContext(), "unpublish_page", { page: replacement })).toMatchObject({ done: expect.stringContaining("off the site") });
    expect(await live(replacement)).toBe(false);
  });

  it("is refused for every legal role, by the role's own name", async () => {
    for (const role of LEGAL_ROLES) {
      const id = await publish(store.id, `Legal ${role}`);
      expect(await pages.setPageRole(owner.account, store.id, role, id), role).toEqual({ ok: true });
      const result = await pages.unpublishPage(owner.account, store.id, id);
      expect(result, role).toMatchObject({ ok: false, code: "legal_page", problems: [expect.stringContaining(`your ${LEGAL_ROLE_COPY[role].name.toLowerCase()}.`)] });
      expect(await live(id), role).toBe(true);
      // Let go in Legal pages ("None"), it may be taken off.
      expect(await pages.setPageRole(owner.account, store.id, role, null)).toEqual({ ok: true });
      expect(await pages.unpublishPage(owner.account, store.id, id), role).toEqual({ ok: true });
    }
  });

  it("is not published twice over: a page already off the site answers that, not the role", async () => {
    const id = await publish(store.id, "Off already");
    expect(await pages.unpublishPage(owner.account, store.id, id)).toEqual({ ok: true });
    expect(await pages.unpublishPage(owner.account, store.id, id)).toEqual({ ok: false, problems: ["That page is not published."] });
  });
});

describe("a special page (D112)", () => {
  it("goes off the site and keeps its place: the standard page shows, and the page is back once published again", async () => {
    const id = await publish(store.id, "Cart page");
    expect(await pages.setPageRole(owner.account, store.id, "cart", id)).toEqual({ ok: true });
    expect(await pages.unpublishProblem(store.id, id)).toBeNull();
    expect(await pages.unpublishPage(owner.account, store.id, id)).toEqual({ ok: true });
    let shop = (await getStore(store.slug))!;
    expect(shop.pageRoles.cart).toBe(id);
    expect(await pages.pageForRole(shop, "cart")).toBeNull();

    const page = (await pages.getPageForEdit(store.id, id))!;
    expect(await pages.savePage(owner.account, store.id, id, page.draft, { publish: true })).toMatchObject({ ok: true });
    shop = (await getStore(store.slug))!;
    expect((await pages.pageForRole(shop, "cart"))?.id).toBe(id);
  });
});

describe("Kaizena Flow's own legal pages", () => {
  it("stay on the site, and its other places still go", async () => {
    // The pages as the Legal pages card on Pages writes them (made, or kept when they are there).
    await writePlatformLegalPages(admin);
    const [terms] = await db().execute<Row>(sql`select id from commerce.pages where store_id is null and type = 'page' and slug = ${PLATFORM_LEGAL_SLUGS.terms} and published_at is not null`);
    const id = String(terms.id);
    expect(await pages.unpublishPage(admin, null, id)).toEqual({
      ok: false,
      code: "legal_page",
      fixAt: "platform_pages",
      problems: [expect.stringContaining("This page is Kaizena Flow's terms of service, so it stays on the site.")],
    });
    expect(await live(id)).toBe(true);
    // Only a page at the address: an article there (`/blog/terms`) is an article like any other.
    const article = await pages.savePage(admin, null, null, { ...newPageContent(), title: "Terms, explained", slug: PLATFORM_LEGAL_SLUGS.terms, rows: body("Terms") }, { publish: true, type: "article" });
    if (!article.ok) throw new Error(article.problems.join(" "));
    expect(await pages.unpublishPage(admin, null, article.id, "article")).toEqual({ ok: true });
    await pages.deletePage(admin, null, article.id, "article");

    // A place of Kaizena Flow's own (`platform_page_roles`) falls back to its standard page, as a store's special page does.
    const [before] = await db().execute<Row>(sql`select page_id from commerce.platform_page_roles where role = 'not_found'`);
    const notFound = await publish(null, "Lost", unique("lost"), admin);
    try {
      expect(await platformRoles.setPlatformPageRole(admin, "not_found", notFound)).toEqual({ ok: true });
      expect(await pages.unpublishPage(admin, null, notFound)).toEqual({ ok: true });
      expect(await platformRoles.platformPageForRole("not_found")).toBeNull();
      expect(await platformRoles.platformRoleOf(notFound)).toBe("not_found");
    } finally {
      await db().execute(sql`delete from commerce.platform_page_roles where role = 'not_found'`);
      if (before) await db().execute(sql`insert into commerce.platform_page_roles (role, page_id) values ('not_found', ${String(before.page_id)}::uuid)`);
    }
  });

  it("include the house store's copies while kaizenaflow.com is served from it (D484), which hold no role", async () => {
    const [house] = await db().execute<Row>(sql`select commerce.house_store() as id`);
    if (!house?.id) return;
    const houseId = String(house.id);
    const [existing] = await db().execute<Row>(sql`select id from commerce.pages where store_id = ${houseId}::uuid and type = 'page' and slug = ${PLATFORM_LEGAL_SLUGS.privacy} and published_at is not null`);
    const privacy = existing ? String(existing.id) : await publish(houseId, "Privacy", PLATFORM_LEGAL_SLUGS.privacy, admin);
    const [setting] = await db().execute<Row>(sql`select site_from_store from commerce.platform_settings`);
    try {
      await db().execute(sql`update commerce.platform_settings set site_from_store = true`);
      expect(await pages.unpublishPage(admin, houseId, privacy)).toMatchObject({
        ok: false,
        code: "legal_page",
        fixAt: "platform_pages",
        problems: [expect.stringContaining("Kaizena Flow's privacy notice")],
      });
      expect(await live(privacy)).toBe(true);
      // With the site served from Kaizena Flow's own pages, the house store's copy is a page like any other.
      await db().execute(sql`update commerce.platform_settings set site_from_store = false`);
      expect(await pages.unpublishProblem(houseId, privacy)).toBeNull();
    } finally {
      await db().execute(sql`update commerce.platform_settings set site_from_store = ${Boolean(setting.site_from_store)}`);
    }
  });
});
