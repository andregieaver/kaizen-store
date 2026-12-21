import { sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { locateBlock } from "@/lib/inline-edit";
import { newPageContent, parsePageContent, type PageBlock, type PageContent } from "@/lib/page-content";
import type { ShowroomLook } from "@/lib/showroom-choices";

import type { Account } from "./auth";

// Who is asking and whether a test is running are set by each test; everything else of these modules is real.
const asked = vi.hoisted(() => ({
  member: null as unknown,
  pass: null as unknown,
  account: null as unknown,
  settings: null as unknown,
  passSettings: null as unknown,
  running: null as { id: string; name: string } | null,
  kinds: [] as unknown[][],
  passKinds: [] as unknown[][],
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {} }));
vi.mock("./auth", async (original) => ({ ...(await original<typeof import("./auth")>()), getAccount: async () => asked.account }));
vi.mock("./permissions", async (original) => ({
  ...(await original<typeof import("./permissions")>()),
  checkPageTypeAccess: async (...args: unknown[]) => {
    asked.kinds.push(args);
    return asked.member;
  },
  // The pass the admin gave the browser on a store's own domain (D193): asked when there is no sign-in.
  checkPassPageTypeAccess: async (...args: unknown[]) => {
    asked.passKinds.push(args);
    return asked.pass;
  },
  // Who may lock a layout (D986), and so change a locked page's showroom: the site's settings, by sign-in or by pass.
  checkPermission: async () => asked.settings,
  checkPassPermission: async () => asked.passSettings,
}));
vi.mock("./experiment-admin", async (original) => {
  const actual = await original<typeof import("./experiment-admin")>();
  return { ...actual, runningTestOf: async (store: string, page: string) => asked.running ?? actual.runningTestOf(store, page) };
});

const pages = await import("./pages");
const edit = await import("./page-showroom-edit");

/**
 * A showroom's look changed from inside its room on the live site (D1067): the page as visitors see it takes the look, the draft with it
 * where its showroom still had the same one, and nothing changes when the look moved on, the page is not live, is in a running test or
 * has a locked layout, the showroom is shared with other pages, or the look is not one the builder could save.
 */

type Row = Record<string, unknown>;
const run = Date.now().toString(36);
let admin: Account;

const showroom = (look?: ShowroomLook): PageBlock =>
  ({ id: "showroom-1", type: "showroom", categories: [], tags: [], sort: "newest", limit: 12, title: "", text: "", ...(look ? { look } : {}) }) as PageBlock;
const content = (slug: string, block: PageBlock = showroom(), more: Partial<PageContent> = {}): PageContent => ({
  ...newPageContent(),
  title: `Page ${slug}`,
  slug,
  rows: [
    {
      id: "row-1",
      type: "row",
      layout: "1",
      columns: [{ id: "column-1", blocks: [{ id: "heading-1", type: "heading", text: "Welcome", level: 2 }, block] }],
    },
  ],
  ...more,
});

const make = async (slug: string, publish: boolean, body = content(slug), owner: string | null = null, mayLock = false) => {
  const result = await pages.savePage(admin, owner, null, body, { publish, mayLock });
  if (!result.ok) throw new Error(result.problems.join(" "));
  return result.id;
};
const stored = async (id: string) => {
  const [row] = await db().execute<Row>(sql`select draft, published, updated_by from commerce.pages where id = ${id}::uuid`);
  return { draft: parsePageContent(row.draft), published: parsePageContent(row.published), by: String(row.updated_by) };
};
const lookOf = (page: PageContent | null, block = "showroom-1"): ShowroomLook | undefined => {
  const found = page ? locateBlock(page.rows, block)?.block : null;
  return found?.type === "showroom" ? found.look : undefined;
};
const versions = async (id: string) =>
  (await db().execute<Row>(sql`select kind from commerce.page_versions where page_id = ${id}::uuid order by created_at desc, id desc`)).map((row) => String(row.kind));

const stores: { id: string; slug: string }[] = [];
async function makeStore(name: string) {
  const email = `showroom-edit-${name}-${run}@example.com`;
  const [request] = await db().execute<Row>(sql`insert into commerce.access_requests (email, name, store_name) values (${email}, ${name}, ${name}) returning id`);
  const slug = `showroom-edit-${name}-${run}`;
  const [store] = await db().execute<Row>(sql`select commerce.approve_access_request(${String(request.id)}::uuid, ${slug}, ${name}, null) as id`);
  stores.push({ id: String(store.id), slug });
  return stores.at(-1)!;
}

beforeAll(async () => {
  const [row] = await db().execute<Row>(sql`
    insert into commerce.accounts (email, name, platform_admin) values (${`showroom-edit-${run}@example.com`}, 'Admin', true)
    returning id, email
  `);
  admin = { id: String(row.id), email: String(row.email), name: "Admin", platformAdmin: true };
});

afterEach(() => {
  asked.member = null;
  asked.pass = null;
  asked.account = null;
  asked.settings = null;
  asked.passSettings = null;
  asked.running = null;
  asked.kinds = [];
  asked.passKinds = [];
});

afterAll(async () => {
  await db().execute(sql`delete from commerce.pages where slug like ${`%-${run}`}`);
  await closeDb();
});

describe("a look as it is kept", () => {
  it("reads the same whatever order its keys came in, and whatever says nothing is left out", () => {
    expect(edit.keptLook({ walls: "ink", mood: "evening", floor: undefined, frames: null })).toEqual({ mood: "evening", walls: "ink" });
    expect(Object.keys(edit.keptLook({ walls: "ink", mood: "evening" }))).toEqual(["mood", "walls"]);
    expect(edit.lookRevision({ walls: "ink", mood: "evening" })).toBe(edit.lookRevision({ mood: "evening", walls: "ink", floor: undefined }));
    expect(edit.lookRevision({ walls: "ink" })).not.toBe(edit.lookRevision({ walls: "clay" }));
    // No look at all is the room as it comes, as an empty one is.
    expect(edit.lookRevision(undefined)).toBe(edit.lookRevision({}));
    expect(edit.keptLook("ink")).toEqual({});
    expect(edit.keptLook(["ink"])).toEqual({});
  });
});

describe("changing a showroom's look on the live page", () => {
  it("changes what visitors see and the draft with it, which had the same look, and keeps a version of it", async () => {
    asked.account = admin;
    const id = await make(`one-${run}`, true);
    const read = await edit.readShowroomLook({ store: null, page: id, block: "showroom-1" });
    expect(read).toMatchObject({ ok: true, look: {}, rev: edit.lookRevision({}) });
    if (!read.ok) throw new Error("not read");

    const look = { mood: "evening", walls: "clay", wallColour: "#335577", wallShine: 0.4, spots: 0.25, lens: false } as const;
    const saved = await edit.saveShowroomLook({ store: null, page: id, block: "showroom-1", rev: read.rev, look });
    expect(saved).toEqual({ ok: true, draftKept: false, look: edit.keptLook(look), rev: edit.lookRevision(look) });
    const after = await stored(id);
    expect(lookOf(after.published)).toEqual(look);
    expect(lookOf(after.draft)).toEqual(look);
    expect(after.by).toBe(admin.id);
    // Nothing else of the showroom or the page moved.
    expect(locateBlock(after.published!.rows, "showroom-1")!.block).toMatchObject({ limit: 12, sort: "newest" });
    expect(locateBlock(after.published!.rows, "heading-1")!.block).toMatchObject({ text: "Welcome" });
    expect((await versions(id))[0]).toBe("site_showroom");

    // The next save starts from the look as it was kept.
    if (!saved.ok) throw new Error("not saved");
    const again = await edit.saveShowroomLook({ store: null, page: id, block: "showroom-1", rev: saved.rev, look: {} });
    expect(again).toEqual({ ok: true, draftKept: false, look: {}, rev: edit.lookRevision({}) });
    // The room as it comes keeps no look at all.
    expect(locateBlock((await stored(id)).published!.rows, "showroom-1")!.block).not.toHaveProperty("look");
  });

  it("writes it down, with where and which settings and never their values", async () => {
    asked.account = admin;
    const id = await make(`log-${run}`, true);
    await edit.saveShowroomLook({ store: null, page: id, block: "showroom-1", rev: edit.lookRevision({}), look: { walls: "ink", wallColour: "#123456" } });
    const [entry] = await db().execute<Row>(sql`select action, details from commerce.audit_log where target_id = ${id} and action like '%_showroom_edited'`);
    expect(String(entry.action)).toBe("platform.page_showroom_edited");
    expect(entry.details).toMatchObject({ block: "showroom-1", settings: ["wallColour", "walls"], draftKept: false });
    expect(JSON.stringify(entry.details)).not.toContain("#123456");
  });

  it("writes nothing, and keeps no version, when the look is the one the page has", async () => {
    asked.account = admin;
    const id = await make(`same-${run}`, true, content(`same-${run}`, showroom({ walls: "ink" })));
    const before = await versions(id);
    const saved = await edit.saveShowroomLook({ store: null, page: id, block: "showroom-1", rev: edit.lookRevision({ walls: "ink" }), look: { walls: "ink" } });
    expect(saved).toMatchObject({ ok: true, draftKept: false, look: { walls: "ink" } });
    expect(await versions(id)).toEqual(before);
    const [entry] = await db().execute<Row>(sql`select count(*)::int as n from commerce.audit_log where target_id = ${id} and action like '%_showroom_edited'`);
    expect(entry.n).toBe(0);
  });

  it("leaves a draft whose showroom has another look alone, and says so", async () => {
    asked.account = admin;
    const slug = `draft-${run}`;
    const id = await make(slug, true);
    // Work in the builder that is not published: the room is dark in the draft.
    const drafted = await pages.savePage(admin, null, id, content(slug, showroom({ mood: "spotlight", walls: "ink" })), { publish: false });
    expect(drafted.ok).toBe(true);

    const saved = await edit.saveShowroomLook({ store: null, page: id, block: "showroom-1", rev: edit.lookRevision({}), look: { floor: "oak" } });
    expect(saved).toMatchObject({ ok: true, draftKept: true, look: { floor: "oak" } });
    const after = await stored(id);
    expect(lookOf(after.published)).toEqual({ floor: "oak" });
    expect(lookOf(after.draft)).toEqual({ mood: "spotlight", walls: "ink" });
  });

  it("refuses a look that moved on since it was read, and changes nothing", async () => {
    asked.account = admin;
    const id = await make(`stale-${run}`, true);
    const rev = edit.lookRevision({});
    expect((await edit.saveShowroomLook({ store: null, page: id, block: "showroom-1", rev, look: { walls: "clay" } })).ok).toBe(true);
    const late = await edit.saveShowroomLook({ store: null, page: id, block: "showroom-1", rev, look: { walls: "ink" } });
    expect(late).toMatchObject({ ok: false, status: 409, code: "conflict" });
    expect(lookOf((await stored(id)).published)).toEqual({ walls: "clay" });
  });

  it("refuses a page that is not live, a showroom that is gone and a component that is no showroom", async () => {
    asked.account = admin;
    const draftOnly = await make(`draftonly-${run}`, false);
    expect(await edit.readShowroomLook({ store: null, page: draftOnly, block: "showroom-1" })).toMatchObject({ ok: false, code: "not_published" });
    expect(await edit.saveShowroomLook({ store: null, page: draftOnly, block: "showroom-1", rev: edit.lookRevision({}), look: { walls: "ink" } })).toMatchObject({ ok: false, code: "not_published" });

    const id = await make(`refuse-${run}`, true);
    for (const block of ["nope", "heading-1"]) {
      expect(await edit.readShowroomLook({ store: null, page: id, block })).toMatchObject({ ok: false, status: 404, code: "not_found" });
      expect(await edit.saveShowroomLook({ store: null, page: id, block, rev: edit.lookRevision({}), look: { walls: "ink" } })).toMatchObject({ ok: false, status: 404, code: "not_found" });
    }
    expect(await edit.readShowroomLook({ store: null, page: "00000000-0000-4000-8000-000000000000", block: "showroom-1" })).toMatchObject({ ok: false, status: 404 });
    expect(lookOf((await stored(id)).published)).toBeUndefined();
  });

  it("checks the look as the builder's save does: a name it does not know is refused, one it never heard of is dropped", async () => {
    asked.account = admin;
    const id = await make(`check-${run}`, true);
    const rev = edit.lookRevision({});
    for (const look of [{ walls: "velvet" }, { wallColour: "red" }, { wallShine: 3 }, { glow: true }, { spots: "bright" }]) {
      expect(await edit.saveShowroomLook({ store: null, page: id, block: "showroom-1", rev, look })).toMatchObject({ ok: false, status: 422, code: "invalid" });
    }
    expect(lookOf((await stored(id)).published)).toBeUndefined();
    // A key that is no setting of a room's is not kept, and the answer says what was.
    const saved = await edit.saveShowroomLook({ store: null, page: id, block: "showroom-1", rev, look: { floor: "marble", script: "alert(1)", limit: 30 } });
    expect(saved).toMatchObject({ ok: true, look: { floor: "marble" }, rev: edit.lookRevision({ floor: "marble" }) });
    const after = await stored(id);
    expect(lookOf(after.published)).toEqual({ floor: "marble" });
    expect(locateBlock(after.published!.rows, "showroom-1")!.block).toMatchObject({ limit: 12 });
  });

  it("leaves a showroom that is shared with other pages to the page builder", async () => {
    asked.account = admin;
    const id = await make(`shared-${run}`, true);
    // The showroom as the use of a global part keeps it (D98): marked with the part it is.
    await db().execute(sql`
      update commerce.pages set published = jsonb_set(published, '{rows,0,columns,0,blocks,1,global}', '"00000000-0000-4000-8000-00000000abcd"') where id = ${id}::uuid
    `);
    const now = await stored(id);
    expect(locateBlock(now.published!.rows, "showroom-1")!.block).toMatchObject({ type: "showroom", global: "00000000-0000-4000-8000-00000000abcd" });
    expect(await edit.readShowroomLook({ store: null, page: id, block: "showroom-1" })).toMatchObject({ ok: false, status: 422, code: "refused", account: { id: admin.id } });
    expect(await edit.saveShowroomLook({ store: null, page: id, block: "showroom-1", rev: edit.lookRevision({}), look: { walls: "ink" } })).toMatchObject({ ok: false, status: 422, code: "refused" });
    expect(lookOf((await stored(id)).published)).toBeUndefined();
  });
});

describe("who may change it, and where", () => {
  it("lets a member who can write the website change their own store's showroom, and writes it down for the store", async () => {
    const store = await makeStore("own");
    const id = await make(`own-${run}`, true, content(`own-${run}`), store.id);
    asked.member = { account: admin, store: { id: store.id, slug: store.slug } };

    const read = await edit.readShowroomLook({ store: store.slug, page: id, block: "showroom-1" });
    expect(read).toMatchObject({ ok: true, look: {}, account: { id: admin.id } });
    const saved = await edit.saveShowroomLook({ store: store.slug, page: id, block: "showroom-1", rev: edit.lookRevision({}), look: { mood: "spotlight" } });
    expect(saved).toMatchObject({ ok: true, draftKept: false });
    expect(lookOf((await stored(id)).published)).toEqual({ mood: "spotlight" });
    // Asked of the page's own type, for writing.
    expect(asked.kinds.at(-1)).toEqual([store.slug, "page", "write"]);
    const [entry] = await db().execute<Row>(sql`select action, store_id from commerce.audit_log where target_id = ${id} and action like '%_showroom_edited'`);
    expect(entry).toMatchObject({ action: "store.page_showroom_edited", store_id: store.id });
  });

  it("refuses the person who may not, a member of another store and a platform admin on a store's page, and tells them nothing more", async () => {
    const store = await makeStore("mine");
    const other = await makeStore("theirs");
    const id = await make(`mine-${run}`, true, content(`mine-${run}`), store.id);
    const attempt = { page: id, block: "showroom-1", rev: edit.lookRevision({}), look: { walls: "ink" } } as const;

    // No right to write the website (or no session at all).
    const read = await edit.readShowroomLook({ store: store.slug, page: id, block: "showroom-1" });
    expect(read).toMatchObject({ ok: false, status: 403, code: "forbidden" });
    expect(read).not.toHaveProperty("account");
    expect(await edit.saveShowroomLook({ store: store.slug, ...attempt })).toMatchObject({ ok: false, status: 403, code: "forbidden" });
    // A member of another store, naming their own store.
    asked.member = { account: admin, store: { id: other.id, slug: other.slug } };
    expect(await edit.saveShowroomLook({ store: other.slug, ...attempt })).toMatchObject({ ok: false, status: 403, code: "forbidden" });
    // A platform admin is not a member of a store's page.
    asked.member = null;
    asked.account = admin;
    expect(await edit.saveShowroomLook({ store: null, ...attempt })).toMatchObject({ ok: false, status: 403, code: "forbidden" });
    expect(lookOf((await stored(id)).published)).toBeUndefined();
  });

  it("keeps Kaizena Flow's own pages to platform admins, and a store's member out of them", async () => {
    const store = await makeStore("kz");
    const id = await make(`house-${run}`, true);
    const attempt = { page: id, block: "showroom-1", rev: edit.lookRevision({}), look: { walls: "ink" } } as const;

    asked.account = { ...admin, platformAdmin: false };
    expect(await edit.saveShowroomLook({ store: null, ...attempt })).toMatchObject({ ok: false, status: 403 });
    asked.account = null;
    expect(await edit.saveShowroomLook({ store: null, ...attempt })).toMatchObject({ ok: false, status: 403 });
    asked.member = { account: admin, store: { id: store.id, slug: store.slug } };
    expect(await edit.saveShowroomLook({ store: store.slug, ...attempt })).toMatchObject({ ok: false, status: 403 });
    expect(lookOf((await stored(id)).published)).toBeUndefined();

    asked.account = admin;
    expect(await edit.saveShowroomLook({ store: null, ...attempt })).toMatchObject({ ok: true, draftKept: false });
  });

  it("leaves a page in a running A/B test as it is, said before anything is chosen and with who asked", async () => {
    const store = await makeStore("ab");
    const id = await make(`ab-${run}`, true, content(`ab-${run}`), store.id);
    asked.member = { account: admin, store: { id: store.id, slug: store.slug } };
    asked.running = { id: "t1", name: "Room test" };

    const read = await edit.readShowroomLook({ store: store.slug, page: id, block: "showroom-1" });
    expect(read).toMatchObject({ ok: false, status: 409, code: "running_test", account: { id: admin.id } });
    const saved = await edit.saveShowroomLook({ store: store.slug, page: id, block: "showroom-1", rev: edit.lookRevision({}), look: { walls: "ink" } });
    expect(saved).toMatchObject({ ok: false, status: 409, code: "running_test" });
    expect(saved.ok === false && saved.message).toContain("Room test");
    expect(lookOf((await stored(id)).published)).toBeUndefined();
  });

  it("changes a page with a locked layout only for who may change the site's settings", async () => {
    const store = await makeStore("lock");
    const slug = `lock-${run}`;
    // Locked by someone who may change the site's settings.
    const id = await make(slug, true, content(slug, showroom(), { layoutLocked: true }), store.id, true);
    const member = { account: admin, store: { id: store.id, slug: store.slug } };
    asked.member = member;
    const attempt = { store: store.slug, page: id, block: "showroom-1", rev: edit.lookRevision({}), look: { walls: "ink" } } as const;

    // May write the website, may not change the site's settings: the look is part of the layout.
    const read = await edit.readShowroomLook({ store: store.slug, page: id, block: "showroom-1" });
    expect(read).toMatchObject({ ok: false, status: 403, code: "refused", account: { id: admin.id } });
    expect(await edit.saveShowroomLook(attempt)).toMatchObject({ ok: false, status: 403, code: "refused" });
    expect(lookOf((await stored(id)).published)).toBeUndefined();

    asked.settings = member;
    expect(await edit.readShowroomLook({ store: store.slug, page: id, block: "showroom-1" })).toMatchObject({ ok: true });
    expect(await edit.saveShowroomLook(attempt)).toMatchObject({ ok: true });
    expect(lookOf((await stored(id)).published)).toEqual({ walls: "ink" });
  });

  it("lets the member behind an editing pass change it on the store's own domain, where no sign-in is seen", async () => {
    const store = await makeStore("pass");
    const other = await makeStore("pass2");
    const id = await make(`pass-${run}`, true, content(`pass-${run}`), store.id);
    const attempt = { store: store.slug, page: id, block: "showroom-1", rev: edit.lookRevision({}), look: { frames: "oak" } } as const;

    // A pass for another store opens nothing here.
    asked.pass = { account: admin, store: { id: other.id, slug: other.slug } };
    expect(await edit.saveShowroomLook(attempt)).toMatchObject({ ok: false, status: 403 });
    expect(lookOf((await stored(id)).published)).toBeUndefined();

    asked.pass = { account: admin, store: { id: store.id, slug: store.slug } };
    expect(await edit.readShowroomLook({ store: store.slug, page: id, block: "showroom-1" })).toMatchObject({ ok: true, look: {} });
    expect(await edit.saveShowroomLook(attempt)).toMatchObject({ ok: true, draftKept: false });
    expect(asked.passKinds.at(-1)).toEqual([store.slug, "page", "write"]);
    expect(lookOf((await stored(id)).published)).toEqual({ frames: "oak" });
    const [entry] = await db().execute<Row>(sql`select action, account_id from commerce.audit_log where target_id = ${id} and action like '%_showroom_edited'`);
    expect(entry).toMatchObject({ action: "store.page_showroom_edited", account_id: admin.id });
  });

  it("changes an article's showroom as a page's, asked for its own kind", async () => {
    const store = await makeStore("kind");
    const article = await pages.savePage(admin, store.id, null, content(`article-${run}`), { publish: true, type: "article" }).then((r) => (r.ok ? r.id : Promise.reject(new Error("not saved"))));
    asked.member = { account: admin, store: { id: store.id, slug: store.slug } };
    const saved = await edit.saveShowroomLook({ store: store.slug, page: article, block: "showroom-1", rev: edit.lookRevision({}), look: { surface: "canvas" } });
    expect(saved.ok).toBe(true);
    expect(asked.kinds.at(-1)).toEqual([store.slug, "article", "write"]);
    const [entry] = await db().execute<Row>(sql`select action from commerce.audit_log where target_id = ${article} and action like '%_showroom_edited'`);
    expect(entry.action).toBe("store.article_showroom_edited");
  });
});
