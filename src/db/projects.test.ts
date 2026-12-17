import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createTestDatabase } from "./testing";

/**
 * Projects and checklists (D903, docs/projects.md 4.3): the rules the database holds, run against real Postgres (PGlite) with every
 * migration applied. Every row is its store's; a list's statuses are its own when it has any, else the store's defaults; a new item gets the
 * default status; the tick and the status agree whichever is changed; an item moved to another list keeps its status by name; a status and a
 * stage belong where they are used; the home project is always a member; the feature needs nothing.
 */

let db: PGlite;
let shop: string;
let other: string;
let account: string;
let counter = 0;

type Row = Record<string, unknown>;

async function one<T = Row>(sql: string, params: unknown[] = []): Promise<T> {
  const { rows } = await db.query<T>(sql, params);
  return rows[0];
}
const rejects = (sql: string, params: unknown[], pattern: RegExp) => expect(db.query(sql, params)).rejects.toThrow(pattern);
const id = async (sql: string, params: unknown[]) => (await one<{ id: string }>(sql, params)).id;

async function store(slug: string): Promise<string> {
  return id("insert into commerce.stores (slug, name, country) values ($1, $1, 'NO') returning id", [slug]);
}

/** The store's default statuses (Life's template): Backlog and To do active, Done, Archived. */
async function defaults(storeId: string, checklistId: string | null = null) {
  const make = (name: string, slug: string, bucket: string, sort: number) =>
    id("insert into commerce.checklist_statuses (store_id, checklist_id, name, slug, bucket, sort_order) values ($1, $2, $3, $4, $5, $6) returning id", [
      storeId,
      checklistId,
      name,
      slug,
      bucket,
      sort,
    ]);
  return { backlog: await make("Backlog", "backlog", "active", 0), todo: await make("To do", "todo", "active", 1), done: await make("Done", "done", "done", 2), archived: await make("Archived", "archived", "archived", 3) };
}

async function checklist(storeId: string, over: { project?: string } = {}): Promise<string> {
  counter += 1;
  return id("insert into commerce.checklists (store_id, title, primary_project_id, created_by) values ($1, $2, $3, $4) returning id", [storeId, `List ${counter}`, over.project ?? null, account]);
}

async function project(storeId: string): Promise<string> {
  counter += 1;
  return id("insert into commerce.projects (store_id, name, created_by) values ($1, $2, $3) returning id", [storeId, `Project ${counter}`, account]);
}

async function item(storeId: string, checklistId: string, over: { status?: string; done?: boolean } = {}): Promise<string> {
  counter += 1;
  return id(
    `insert into commerce.checklist_items (store_id, checklist_id, title, status_id, done_at)
     values ($1, $2, $3, $4, case when $5 then now() end) returning id`,
    [storeId, checklistId, `Item ${counter}`, over.status ?? null, over.done ?? false],
  );
}

const itemRow = (itemId: string) => one<{ status_id: string | null; done: boolean; checklist_id: string }>("select status_id, done_at is not null as done, checklist_id from commerce.checklist_items where id = $1", [itemId]);
const homeOf = async (checklistId: string) => (await one<{ p: string | null }>("select primary_project_id as p from commerce.checklists where id = $1", [checklistId])).p;
const membersOf = async (checklistId: string) =>
  (await db.query<{ project_id: string }>("select project_id from commerce.project_checklists where checklist_id = $1 order by created_at", [checklistId])).rows.map((r) => r.project_id);

let shopStatuses: Awaited<ReturnType<typeof defaults>>;

beforeAll(async () => {
  db = await createTestDatabase();
  shop = await store("projects-shop");
  other = await store("projects-other");
  account = await id("insert into commerce.accounts (email) values ('planner@example.com') returning id", []);
  shopStatuses = await defaults(shop);
  await defaults(other);
});

afterAll(async () => {
  await db.close();
});

describe("the feature", () => {
  it("needs nothing, so a website or a workspace plans its work too", async () => {
    expect(await one("select commerce.feature_needs('projects') as needs")).toEqual({ needs: [] });
    await db.query("update commerce.stores set features = array['projects'] where id = $1", [other]);
    expect(await one("select commerce.feature_on($1, 'projects') as on", [other])).toEqual({ on: true });
    await db.query("update commerce.stores set features = '{}' where id = $1", [other]);
  });
});

describe("every row is its store's", () => {
  it("refuses a list, a status, an item or a stage of another store", async () => {
    const list = await checklist(shop);
    const theirs = await project(other);
    await rejects("insert into commerce.checklist_items (store_id, checklist_id, title) values ($1, $2, 'Elsewhere')", [other, list], /checklist_items_checklist_fk/);
    await rejects("insert into commerce.project_checklists (store_id, project_id, checklist_id) values ($1, $2, $3)", [shop, theirs, list], /project_checklists_project_fk/);
    await rejects("insert into commerce.checklist_statuses (store_id, checklist_id, name, slug) values ($1, $2, 'Mine', 'mine')", [other, list], /checklist_statuses_checklist_fk/);
    const theirStatus = await one<{ id: string }>("select id from commerce.checklist_statuses where store_id = $1 and checklist_id is null limit 1", [other]);
    await rejects("insert into commerce.checklist_items (store_id, checklist_id, title, status_id) values ($1, $2, 'Borrowed', $3)", [shop, list, theirStatus.id], /checklist_items_status_fk/);
  });

  it("keeps texts, buckets, colours, priorities, dates and money in their bounds", async () => {
    const list = await checklist(shop);
    await rejects("insert into commerce.projects (store_id, name) values ($1, ' padded ')", [shop], /projects_name/);
    await rejects("insert into commerce.projects (store_id, name, status) values ($1, 'Odd', 'paused')", [shop], /projects_status/);
    await rejects("insert into commerce.projects (store_id, name, health) values ($1, 'Odd', 'blue')", [shop], /projects_health/);
    await rejects("insert into commerce.projects (store_id, name, colour) values ($1, 'Odd', '#ff0000')", [shop], /projects_colour/);
    await rejects("insert into commerce.checklist_statuses (store_id, name, slug, bucket) values ($1, 'Odd', 'odd', 'later')", [shop], /checklist_statuses_bucket/);
    await rejects("insert into commerce.checklist_statuses (store_id, name, slug) values ($1, 'Upper', 'Upper')", [shop], /checklist_statuses_slug/);
    await rejects("insert into commerce.checklist_statuses (store_id, name, slug) values ($1, 'Again', 'todo')", [shop], /checklist_statuses_slug_key/);
    await rejects("insert into commerce.checklist_items (store_id, checklist_id, title, priority) values ($1, $2, 'Odd', 'urgent')", [shop, list], /checklist_items_priority/);
    await rejects(
      "insert into commerce.checklist_items (store_id, checklist_id, title, start_at, due_at) values ($1, $2, 'Backwards', now(), now() - interval '1 day')",
      [shop, list],
      /checklist_items_dates/,
    );
    await rejects("insert into commerce.checklist_items (store_id, checklist_id, title, cost_minor) values ($1, $2, 'No currency', 100)", [shop, list], /checklist_items_cost/);
    await rejects("insert into commerce.checklists (store_id, title, advanced_features) values ($1, 'Odd', '[]')", [shop], /checklists_features/);
    await db.query("insert into commerce.checklist_items (store_id, checklist_id, title, cost_minor, cost_currency) values ($1, $2, 'Paint', 24900, 'NOK')", [shop, list]);
  });
});

describe("a list's statuses", () => {
  it("are the store's defaults until the list has its own, which then replace them", async () => {
    const list = await checklist(shop);
    const before = await db.query<{ status_id: string }>("select status_id from commerce.checklist_effective_statuses($1, $2) order by sort_order", [shop, list]);
    expect(before.rows.map((r) => r.status_id)).toEqual([shopStatuses.backlog, shopStatuses.todo, shopStatuses.done, shopStatuses.archived]);
    const own = await defaults(shop, list);
    const after = await db.query<{ status_id: string }>("select status_id from commerce.checklist_effective_statuses($1, $2) order by sort_order", [shop, list]);
    expect(after.rows.map((r) => r.status_id)).toEqual([own.backlog, own.todo, own.done, own.archived]);
  });

  it("give a new item the first active status, or the first done one when it is made ticked", async () => {
    const list = await checklist(shop);
    expect((await itemRow(await item(shop, list))).status_id).toBe(shopStatuses.backlog);
    const ticked = await itemRow(await item(shop, list, { done: true }));
    expect(ticked).toMatchObject({ status_id: shopStatuses.done, done: true });
  });

  it("refuse a status of another list", async () => {
    const mine = await checklist(shop);
    const theirs = await checklist(shop);
    const own = await defaults(shop, theirs);
    await rejects("insert into commerce.checklist_items (store_id, checklist_id, title, status_id) values ($1, $2, 'Borrowed', $3)", [shop, mine, own.todo], /checklist_item.status_scope/);
  });
});

describe("the tick and the status agree", () => {
  it("ticks when a done or archived status is chosen, and unticks for an active one", async () => {
    const list = await checklist(shop);
    const i = await item(shop, list);
    await db.query("update commerce.checklist_items set status_id = $2 where id = $1", [i, shopStatuses.done]);
    expect(await itemRow(i)).toMatchObject({ done: true });
    await db.query("update commerce.checklist_items set status_id = $2 where id = $1", [i, shopStatuses.todo]);
    expect(await itemRow(i)).toMatchObject({ done: false });
    await db.query("update commerce.checklist_items set status_id = $2 where id = $1", [i, shopStatuses.archived]);
    expect(await itemRow(i)).toMatchObject({ done: true });
  });

  it("moves to the first done status when ticked, and back to the first active one when unticked from a finished status", async () => {
    const list = await checklist(shop);
    const i = await item(shop, list, { status: shopStatuses.todo });
    await db.query("update commerce.checklist_items set done_at = now() where id = $1", [i]);
    expect(await itemRow(i)).toMatchObject({ status_id: shopStatuses.done, done: true });
    await db.query("update commerce.checklist_items set done_at = null where id = $1", [i]);
    expect(await itemRow(i)).toMatchObject({ status_id: shopStatuses.backlog, done: false });
  });

  it("keeps a deliberate active status when unticked, and the tick when the status is cleared", async () => {
    const list = await checklist(shop);
    const own = await defaults(shop, list);
    const blocked = await id("insert into commerce.checklist_statuses (store_id, checklist_id, name, slug, bucket, sort_order) values ($1, $2, 'Blocked', 'blocked', 'active', 5) returning id", [
      shop,
      list,
    ]);
    const i = await item(shop, list, { status: blocked });
    // Ticking a blocked item moves it to done; unticking a done one goes to the first active status, not back to Blocked.
    await db.query("update commerce.checklist_items set done_at = now() where id = $1", [i]);
    expect(await itemRow(i)).toMatchObject({ status_id: own.done });
    const j = await item(shop, list, { status: blocked });
    await db.query("update commerce.checklist_items set title = 'Renamed' where id = $1", [j]);
    expect(await itemRow(j)).toMatchObject({ status_id: blocked, done: false });
    await db.query("update commerce.checklist_items set done_at = now() where id = $1", [j]);
    await db.query("update commerce.checklist_items set status_id = null where id = $1", [j]);
    expect(await itemRow(j)).toMatchObject({ status_id: null, done: true });
  });

  it("never refuses a tick in a list without a done status", async () => {
    const list = await checklist(shop);
    await id("insert into commerce.checklist_statuses (store_id, checklist_id, name, slug, bucket) values ($1, $2, 'Open', 'open', 'active') returning id", [shop, list]);
    const i = await item(shop, list);
    await db.query("update commerce.checklist_items set done_at = now() where id = $1", [i]);
    expect(await itemRow(i)).toMatchObject({ done: true });
  });
});

describe("an item moved to another list", () => {
  it("keeps its status by name there, or takes the new list's default", async () => {
    const from = await checklist(shop);
    const to = await checklist(shop);
    const own = await defaults(shop, to);
    const i = await item(shop, from, { status: shopStatuses.todo });
    await db.query("update commerce.checklist_items set checklist_id = $2 where id = $1", [i, to]);
    expect(await itemRow(i)).toMatchObject({ status_id: own.todo, checklist_id: to });
    const plain = await checklist(shop);
    const k = await item(shop, to, { status: own.done });
    await db.query("update commerce.checklist_items set checklist_id = $2 where id = $1", [k, plain]);
    expect(await itemRow(k)).toMatchObject({ status_id: shopStatuses.done, done: true });
  });

  it("loses its stage in a project the new list is not in", async () => {
    const p = await project(shop);
    const inside = await checklist(shop, { project: p });
    const outside = await checklist(shop);
    const i = await item(shop, inside);
    await db.query("insert into commerce.project_item_stages (store_id, project_id, item_id) values ($1, $2, $3)", [shop, p, i]);
    await db.query("update commerce.checklist_items set checklist_id = $2 where id = $1", [i, outside]);
    expect(await one("select count(*)::int as n from commerce.project_item_stages where item_id = $1", [i])).toEqual({ n: 0 });
  });
});

describe("subtasks", () => {
  it("go with their item, start without a status, and keep tick and status together once they have one", async () => {
    const list = await checklist(shop);
    const i = await item(shop, list);
    const plain = await id("insert into commerce.checklist_subtasks (store_id, item_id, title) values ($1, $2, 'Step') returning id", [shop, i]);
    expect(await one("select status_id from commerce.checklist_subtasks where id = $1", [plain])).toEqual({ status_id: null });
    await db.query("update commerce.checklist_subtasks set done_at = now() where id = $1", [plain]);
    expect(await one("select status_id, done_at is not null as done from commerce.checklist_subtasks where id = $1", [plain])).toEqual({ status_id: null, done: true });
    const tracked = await id("insert into commerce.checklist_subtasks (store_id, item_id, title, status_id) values ($1, $2, 'Tracked', $3) returning id", [shop, i, shopStatuses.done]);
    expect(await one("select done_at is not null as done from commerce.checklist_subtasks where id = $1", [tracked])).toEqual({ done: true });
    await db.query("update commerce.checklist_subtasks set done_at = null where id = $1", [tracked]);
    expect(await one("select status_id from commerce.checklist_subtasks where id = $1", [tracked])).toEqual({ status_id: shopStatuses.backlog });
    await db.query("delete from commerce.checklist_items where id = $1", [i]);
    expect(await one("select count(*)::int as n from commerce.checklist_subtasks where item_id = $1", [i])).toEqual({ n: 0 });
  });

  it("refuse a status of another list", async () => {
    const list = await checklist(shop);
    const elsewhere = await checklist(shop);
    const own = await defaults(shop, elsewhere);
    const i = await item(shop, list);
    await rejects("insert into commerce.checklist_subtasks (store_id, item_id, title, status_id) values ($1, $2, 'Borrowed', $3)", [shop, i, own.todo], /checklist_subtask.status_scope/);
  });
});

describe("projects and their lists", () => {
  it("make a list's first project its home, and setting a home links it", async () => {
    const p = await project(shop);
    const q = await project(shop);
    const list = await checklist(shop);
    await db.query("insert into commerce.project_checklists (store_id, project_id, checklist_id) values ($1, $2, $3)", [shop, p, list]);
    await db.query("insert into commerce.project_checklists (store_id, project_id, checklist_id) values ($1, $2, $3)", [shop, q, list]);
    expect(await homeOf(list)).toBe(p);
    const r = await project(shop);
    await db.query("update commerce.checklists set primary_project_id = $2 where id = $1", [list, r]);
    expect(await membersOf(list)).toEqual([p, q, r]);
  });

  it("move the home to another member when unlinked, or clear it, and forget the items' stages there", async () => {
    const p = await project(shop);
    const q = await project(shop);
    const list = await checklist(shop, { project: p });
    await db.query("insert into commerce.project_checklists (store_id, project_id, checklist_id) values ($1, $2, $3)", [shop, q, list]);
    const i = await item(shop, list);
    await db.query("insert into commerce.project_item_stages (store_id, project_id, item_id) values ($1, $2, $3)", [shop, p, i]);
    await db.query("delete from commerce.project_checklists where project_id = $1 and checklist_id = $2", [p, list]);
    expect(await homeOf(list)).toBe(q);
    expect(await one("select count(*)::int as n from commerce.project_item_stages where item_id = $1", [i])).toEqual({ n: 0 });
    await db.query("delete from commerce.projects where id = $1", [q]);
    expect(await homeOf(list)).toBeNull();
    expect(await membersOf(list)).toEqual([]);
  });

  it("keep a stage to items of the project's lists and to the project's own or default stages", async () => {
    const p = await project(shop);
    const q = await project(shop);
    const list = await checklist(shop, { project: p });
    const loose = await checklist(shop);
    const i = await item(shop, list);
    const j = await item(shop, loose);
    await rejects("insert into commerce.project_item_stages (store_id, project_id, item_id) values ($1, $2, $3)", [shop, p, j], /project_item_stage.not_member/);
    const theirs = await id("insert into commerce.project_statuses (store_id, project_id, name, slug) values ($1, $2, 'Shortlist', 'shortlist') returning id", [shop, q]);
    await rejects("insert into commerce.project_item_stages (store_id, project_id, item_id, status_id) values ($1, $2, $3, $4)", [shop, p, i, theirs], /project_item_stage.status_scope/);
    const mine = await id("insert into commerce.project_statuses (store_id, project_id, name, slug) values ($1, $2, 'Prospect', 'prospect') returning id", [shop, p]);
    await db.query("insert into commerce.project_item_stages (store_id, project_id, item_id, status_id) values ($1, $2, $3, $4)", [shop, p, i, mine]);
    const stages = await db.query<{ status_id: string }>("select status_id from commerce.project_effective_stages($1, $2)", [shop, p]);
    expect(stages.rows.map((r) => r.status_id)).toEqual([mine]);
  });

  it("keeps an item's stage when the stage is deleted, as none (the project's first)", async () => {
    const p = await project(shop);
    const list = await checklist(shop, { project: p });
    const i = await item(shop, list);
    const stage = await id("insert into commerce.project_statuses (store_id, project_id, name, slug) values ($1, $2, 'Review', 'review') returning id", [shop, p]);
    await db.query("insert into commerce.project_item_stages (store_id, project_id, item_id, status_id) values ($1, $2, $3, $4)", [shop, p, i, stage]);
    await db.query("delete from commerce.project_statuses where id = $1", [stage]);
    expect(await one("select status_id from commerce.project_item_stages where item_id = $1", [i])).toEqual({ status_id: null });
  });
});

describe("folds and blocking", () => {
  it("fold a section of the list's own only, once per person", async () => {
    const list = await checklist(shop);
    const elsewhere = await checklist(shop);
    const section = await id("insert into commerce.checklist_sections (store_id, checklist_id, title) values ($1, $2, 'Before') returning id", [shop, elsewhere]);
    await rejects("insert into commerce.checklist_folds (store_id, checklist_id, account_id, section_id) values ($1, $2, $3, $4)", [shop, list, account, section], /checklist_folds_section_fk/);
    await db.query("insert into commerce.checklist_folds (store_id, checklist_id, account_id) values ($1, $2, $3)", [shop, list, account]);
    await rejects("insert into commerce.checklist_folds (store_id, checklist_id, account_id) values ($1, $2, $3)", [shop, list, account], /checklist_folds_key/);
  });

  it("forget a blocking item that is deleted, and never block an item by itself", async () => {
    const list = await checklist(shop);
    const first = await item(shop, list);
    const second = await item(shop, list);
    await db.query("update commerce.checklist_items set blocked_by_item_id = $2, blocked_reason = 'Waiting for the supplier' where id = $1", [second, first]);
    await rejects("update commerce.checklist_items set blocked_by_item_id = id where id = $1", [first], /checklist_items_not_self_blocked/);
    await db.query("delete from commerce.checklist_items where id = $1", [first]);
    expect(await one("select blocked_by_item_id, checklist_id from commerce.checklist_items where id = $1", [second])).toEqual({ blocked_by_item_id: null, checklist_id: list });
  });
});

describe("labels and comments (P4.6, P4.4)", () => {
  const label = (storeId: string, kind: string, name: string) =>
    id("insert into commerce.project_labels (store_id, kind, name, slug) values ($1, $2, $3, lower($3)) returning id", [storeId, kind, name]);

  it("give a task one category and several tags, each of its kind, and take them off with the label", async () => {
    const list = await checklist(shop);
    const task = await item(shop, list);
    const shopping = await label(shop, "category", "Shopping");
    const urgent = await label(shop, "tag", "Urgent");
    const later = await label(shop, "tag", "Later");
    await rejects("update commerce.checklist_items set category_id = $2 where id = $1", [task, urgent], /checklist_item\.category_kind/);
    await db.query("update commerce.checklist_items set category_id = $2 where id = $1", [task, shopping]);
    await rejects("insert into commerce.checklist_item_tags (store_id, item_id, label_id) values ($1, $2, $3)", [shop, task, shopping], /checklist_item\.tag_kind/);
    await db.query("insert into commerce.checklist_item_tags (store_id, item_id, label_id) values ($1, $2, $3), ($1, $2, $4)", [shop, task, urgent, later]);
    await rejects("update commerce.project_labels set kind = 'category' where id = $1", [urgent], /checklist_item\.label_kind_fixed/);
    await db.query("delete from commerce.project_labels where id in ($1, $2)", [shopping, urgent]);
    expect(await one("select category_id, checklist_id from commerce.checklist_items where id = $1", [task])).toEqual({ category_id: null, checklist_id: list });
    expect((await db.query("select label_id from commerce.checklist_item_tags where item_id = $1", [task])).rows).toEqual([{ label_id: later }]);
  });

  it("refuse another store's label, a label's name twice in its kind, and an empty comment", async () => {
    const list = await checklist(shop);
    const task = await item(shop, list);
    const theirs = await label(other, "category", "Theirs");
    await rejects("update commerce.checklist_items set category_id = $2 where id = $1", [task, theirs], /checklist_items_category_fk|checklist_item\.category_kind/);
    await label(shop, "tag", "Twice");
    await rejects("insert into commerce.project_labels (store_id, kind, name, slug) values ($1, 'tag', 'Twice', 'twice')", [shop], /project_labels_slug_key/);
    await label(shop, "category", "Twice");
    await rejects("insert into commerce.checklist_item_comments (store_id, item_id, written_by, body) values ($1, $2, $3, '  ')", [shop, task, account], /checklist_item_comments_body/);
    await db.query("insert into commerce.checklist_item_comments (store_id, item_id, written_by, body) values ($1, $2, $3, 'Ordered from the usual supplier.')", [shop, task, account]);
    await db.query("delete from commerce.checklist_items where id = $1", [task]);
    expect(await one("select count(*)::int as n from commerce.checklist_item_comments where item_id = $1", [task])).toEqual({ n: 0 });
  });

  it("keep a task's newest status update on the task, through additions and deletions (D1037)", async () => {
    const list = await checklist(shop);
    const task = await item(shop, list);
    const note = (body: string, at: string) =>
      id("insert into commerce.checklist_item_status_notes (store_id, item_id, written_by, body, created_at) values ($1, $2, $3, $4, $5) returning id", [shop, task, account, body, at]);
    const line = () => one("select status_note, status_note_at::text as at from commerce.checklist_items where id = $1", [task]);

    // One sentence: trimmed, one line, at most 200 characters.
    for (const body of ["", "  Padded  ", "Two\nlines", "Tab\there", "x".repeat(201)]) {
      await rejects("insert into commerce.checklist_item_status_notes (store_id, item_id, written_by, body) values ($1, $2, $3, $4)", [shop, task, account, body], /checklist_item_status_notes_body/);
    }
    expect(await line()).toEqual({ status_note: null, at: null });

    const first = await note("Waiting for the supplier's answer.", "2026-12-01 09:00:00+00");
    const second = await note("Supplier answered; ordering today.", "2026-12-02 09:00:00+00");
    // Written out of order, the newest still wins.
    await note("x".repeat(200), "2026-11-01 09:00:00+00");
    expect(await line()).toEqual({ status_note: "Supplier answered; ordering today.", at: "2026-12-02 09:00:00+00" });

    await db.query("delete from commerce.checklist_item_status_notes where id = $1", [second]);
    expect(await line()).toEqual({ status_note: "Waiting for the supplier's answer.", at: "2026-12-01 09:00:00+00" });
    await db.query("delete from commerce.checklist_item_status_notes where id = $1", [first]);
    expect((await line()).status_note).toBe("x".repeat(200));
    await db.query("delete from commerce.checklist_item_status_notes where item_id = $1", [task]);
    expect(await line()).toEqual({ status_note: null, at: null });

    // Another store's task cannot be given one, and a task deleted takes its updates with it.
    const theirs = await item(other, await checklist(other));
    await rejects("insert into commerce.checklist_item_status_notes (store_id, item_id, body) values ($1, $2, 'Nope.')", [shop, theirs], /checklist_item_status_notes_item_fk/);
    await note("About to go.", "2026-12-03 09:00:00+00");
    await db.query("delete from commerce.checklist_items where id = $1", [task]);
    expect(await one("select count(*)::int as n from commerce.checklist_item_status_notes where item_id = $1", [task])).toEqual({ n: 0 });
  });
});

describe("where a task came from (D904 P8.3a)", () => {
  const conversation = (storeId: string) =>
    id("insert into commerce.support_conversations (store_id, source, handler, token_hash, locale) values ($1, 'site', 'ai', md5(gen_random_uuid()::text), 'en') returning id", [storeId]);

  it("links a task to a conversation of its own store only, and keeps the task when the conversation goes", async () => {
    const list = await checklist(shop);
    const task = await item(shop, list);
    const ours = await conversation(shop);
    await rejects("update commerce.checklist_items set conversation_id = $2 where id = $1", [task, await conversation(other)], /checklist_item\.conversation_store/);
    await db.query("update commerce.checklist_items set conversation_id = $2 where id = $1", [task, ours]);
    await db.query("delete from commerce.support_conversations where id = $1", [ours]);
    expect(await one("select conversation_id, title is not null as kept from commerce.checklist_items where id = $1", [task])).toEqual({ conversation_id: null, kept: true });
  });

  it("gives a task one source at most, and only one of its store", async () => {
    const list = await checklist(shop);
    const task = await item(shop, list);
    await rejects("update commerce.checklist_items set conversation_id = $2, order_id = gen_random_uuid() where id = $1", [task, await conversation(shop)], /checklist_items_one_source/);
    await rejects("update commerce.checklist_items set order_id = gen_random_uuid() where id = $1", [task], /checklist_items_order_fk/);
    await rejects("update commerce.checklist_items set review_id = gen_random_uuid() where id = $1", [task], /checklist_items_review_fk/);
    await rejects("update commerce.checklist_items set return_id = gen_random_uuid() where id = $1", [task], /checklist_items_return_fk/);
  });
});

describe("the customer a task is about (D903 P4.7)", () => {
  const customer = (storeId: string) => {
    counter += 1;
    return id("insert into commerce.customers (store_id, email) values ($1, $2) returning id", [storeId, `buyer${counter}@example.com`]);
  };

  it("names a customer of its own store only, and keeps the task when the customer goes", async () => {
    const task = await item(shop, await checklist(shop));
    await rejects("update commerce.checklist_items set customer_id = $2 where id = $1", [task, await customer(other)], /checklist_items_customer_fk/);
    const buyer = await customer(shop);
    await db.query("update commerce.checklist_items set customer_id = $2 where id = $1", [task, buyer]);
    await db.query("delete from commerce.customers where id = $1", [buyer]);
    expect(await one("select customer_id, store_id = $2 as kept from commerce.checklist_items where id = $1", [task, shop])).toEqual({ customer_id: null, kept: true });
  });

  it("is beside a task's source, not one of them: a task from a conversation can also name its customer", async () => {
    const buyer = await customer(shop);
    const talk = await id("insert into commerce.support_conversations (store_id, source, handler, token_hash, locale) values ($1, 'site', 'ai', md5(gen_random_uuid()::text), 'en') returning id", [shop]);
    const task = await item(shop, await checklist(shop));
    await db.query("update commerce.checklist_items set conversation_id = $2, customer_id = $3 where id = $1", [task, talk, buyer]);
    expect(await one("select conversation_id = $2 as sourced, customer_id = $3 as about from commerce.checklist_items where id = $1", [task, talk, buyer])).toEqual({ sourced: true, about: true });
  });
});

describe("a project from a deal (D904 P8.3b)", () => {
  it("names a deal of its own store only, and keeps the project when the deal goes", async () => {
    const pipeline = await id("insert into commerce.deal_pipelines (store_id, name) values ($1, 'Sales') returning id", [shop]);
    const stage = await id("insert into commerce.deal_stages (store_id, pipeline_id, name, position) values ($1, $2, 'New', 0) returning id", [shop, pipeline]);
    const deal = await id("insert into commerce.deals (store_id, title, pipeline_id, stage_id, currency) values ($1, 'Shop fit-out', $2, $3, 'NOK') returning id", [shop, pipeline, stage]);
    const work = await project(shop);
    await rejects("update commerce.projects set deal_id = $2 where id = $1", [await project(other), deal], /projects_deal_fk/);
    await db.query("update commerce.projects set deal_id = $2 where id = $1", [work, deal]);
    await db.query("delete from commerce.deals where id = $1", [deal]);
    expect(await one("select deal_id from commerce.projects where id = $1", [work])).toEqual({ deal_id: null });
  });

  it("a task names a deal of its own store only as a next step, beside its customer, and stays when the deal goes (D910)", async () => {
    const pipeline = await id("insert into commerce.deal_pipelines (store_id, name) values ($1, 'Pipeline') returning id", [shop]);
    const stage = await id("insert into commerce.deal_stages (store_id, pipeline_id, name, position) values ($1, $2, 'New', 0) returning id", [shop, pipeline]);
    const deal = await id("insert into commerce.deals (store_id, title, pipeline_id, stage_id, currency) values ($1, 'Showroom', $2, $3, 'NOK') returning id", [shop, pipeline, stage]);
    const buyer = await id("insert into commerce.customers (store_id, email) values ($1, 'deal-buyer@example.com') returning id", [shop]);
    const task = await item(shop, await checklist(shop));
    await rejects("update commerce.checklist_items set deal_id = $2 where id = $1", [await item(other, await checklist(other)), deal], /checklist_items_deal_fk/);
    await db.query("update commerce.checklist_items set deal_id = $2, customer_id = $3 where id = $1", [task, deal, buyer]);
    await db.query("delete from commerce.deals where id = $1", [deal]);
    expect(await one("select deal_id, customer_id = $2 as about from commerce.checklist_items where id = $1", [task, buyer])).toEqual({ deal_id: null, about: true });
  });
});

describe("a list's time on a Work assignment (D904 P8.3d)", () => {
  let clients = 0;
  const assignment = async (storeId: string) => {
    const client = await id("insert into commerce.work_clients (store_id, name, currency) values ($1, $2, 'NOK') returning id", [storeId, `Client ${++clients}`]);
    return id("insert into commerce.work_assignments (store_id, client_id, name) values ($1, $2, 'Fit-out') returning id", [storeId, client]);
  };
  const entry = (storeId: string, assignmentId: string) =>
    id("insert into commerce.work_time_entries (store_id, assignment_id, account_id, work_date, minutes) values ($1, $2, $3, '2026-11-20', 45) returning id", [storeId, assignmentId, account]);

  it("names an assignment of its own store only, and keeps the list when the assignment goes", async () => {
    const mine = await assignment(shop);
    const list = await checklist(shop);
    await rejects("update commerce.checklists set assignment_id = $2 where id = $1", [await checklist(other), mine], /checklists_assignment_fk/);
    await db.query("update commerce.checklists set assignment_id = $2 where id = $1", [list, mine]);
    await db.query("delete from commerce.work_assignments where id = $1", [mine]);
    expect(await one("select assignment_id from commerce.checklists where id = $1", [list])).toEqual({ assignment_id: null });
  });

  it("links a task to time of its own store, and drops only the link when the task or the entry goes", async () => {
    const mine = await assignment(shop);
    const task = await item(shop, await checklist(shop));
    const kept = await entry(shop, mine);
    const gone = await entry(shop, mine);
    await rejects("insert into commerce.checklist_item_time (store_id, item_id, time_entry_id) values ($1, $2, $3)", [other, task, kept], /checklist_item_time_item_fk/);
    await db.query("insert into commerce.checklist_item_time (store_id, item_id, time_entry_id) values ($1, $2, $3), ($1, $2, $4)", [shop, task, kept, gone]);
    // One task a time entry: a second link of the same entry is refused.
    await rejects("insert into commerce.checklist_item_time (store_id, item_id, time_entry_id) values ($1, $2, $3)", [shop, task, kept], /checklist_item_time_store_id_time_entry_id_pk/);
    await db.query("delete from commerce.work_time_entries where id = $1", [gone]);
    expect(await one("select count(*)::int as n from commerce.checklist_item_time where item_id = $1", [task])).toEqual({ n: 1 });
    await db.query("delete from commerce.checklist_items where id = $1", [task]);
    expect(await one("select count(*)::int as n from commerce.work_time_entries where id = $1", [kept])).toEqual({ n: 1 });
    expect(await one("select count(*)::int as n from commerce.checklist_item_time where time_entry_id = $1", [kept])).toEqual({ n: 0 });
  });
});

describe("reminders on tasks and lists (D903 P4.3)", () => {
  const nextAt = async (id: string) => (await one<{ next_at: string | null }>("select next_at::text from commerce.checklist_reminders where id = $1", [id])).next_at;

  it("are on a task or a list, at a moment, before a due time (a task's only) or repeating (a list's only), sent some way", async () => {
    const list = await checklist(shop);
    const task = await item(shop, list);
    await rejects("insert into commerce.checklist_reminders (store_id, item_id, checklist_id, remind_at) values ($1, $2, $3, now())", [shop, task, list], /checklist_reminders_target/);
    await rejects("insert into commerce.checklist_reminders (store_id, checklist_id, offset_minutes) values ($1, $2, 15)", [shop, list], /checklist_reminders_when/);
    await rejects("insert into commerce.checklist_reminders (store_id, item_id, recurrence) values ($1, $2, '{}')", [shop, task], /checklist_reminders_when/);
    await rejects("insert into commerce.checklist_reminders (store_id, item_id, remind_at, offset_minutes) values ($1, $2, now(), 15)", [shop, task], /checklist_reminders_when/);
    await rejects("insert into commerce.checklist_reminders (store_id, item_id, remind_at, channels) values ($1, $2, now(), '{sms}')", [shop, task], /checklist_reminders_channels/);
    await rejects("insert into commerce.checklist_reminders (store_id, item_id, remind_at) values ($1, $2, now())", [other, task], /checklist_reminders_item_fk/);
    await db.query("insert into commerce.checklist_reminders (store_id, checklist_id, recurrence, next_at) values ($1, $2, '{\"freq\":\"daily\",\"times\":[\"09:00\"]}', now())", [shop, list]);
  });

  it("before a due time come that long before it, again when it moves, and not while the task has none", async () => {
    const task = await item(shop, await checklist(shop));
    const early = await id("insert into commerce.checklist_reminders (store_id, item_id, offset_minutes) values ($1, $2, 60) returning id", [shop, task]);
    expect(await nextAt(early)).toBeNull();
    await db.query("update commerce.checklist_items set due_at = '2026-12-01 10:00+00' where id = $1", [task]);
    expect(await nextAt(early)).toBe("2026-12-01 09:00:00+00");
    // Sent: the job clears it; a new due time arms it again.
    await db.query("update commerce.checklist_reminders set next_at = null, fired_at = now() where id = $1", [early]);
    await db.query("update commerce.checklist_items set due_at = '2026-12-02 10:00+00' where id = $1", [task]);
    expect(await one("select next_at::text, fired_at from commerce.checklist_reminders where id = $1", [early])).toEqual({ next_at: "2026-12-02 09:00:00+00", fired_at: null });
    // One added to a task with a due time is armed at once; a due time taken away disarms both.
    const atDue = await id("insert into commerce.checklist_reminders (store_id, item_id, offset_minutes) values ($1, $2, 0) returning id", [shop, task]);
    expect(await nextAt(atDue)).toBe("2026-12-02 10:00:00+00");
    await db.query("update commerce.checklist_items set due_at = null where id = $1", [task]);
    expect([await nextAt(early), await nextAt(atDue)]).toEqual([null, null]);
    // A task deleted takes its reminders with it.
    await db.query("delete from commerce.checklist_items where id = $1", [task]);
    expect(await one("select count(*)::int as n from commerce.checklist_reminders where item_id = $1", [task])).toEqual({ n: 0 });
  });
});

describe("Projects' events (D903 P5.2)", () => {
  /** The store's events about a subject, in the log's order. */
  const about = async (storeId: string, subjectId: string) =>
    (await db.query<{ event: string }>("select event from commerce.events where store_id = $1 and subject_id = $2 order by tx, id", [storeId, subjectId])).rows.map((r) => r.event);

  it("a project made and its status changed, never for a save that keeps the status", async () => {
    const work = await project(shop);
    await db.query("update commerce.projects set status = 'blocked' where id = $1", [work]);
    await db.query("update commerce.projects set name = 'Renamed', status = 'blocked' where id = $1", [work]);
    await db.query("update commerce.projects set status = 'done' where id = $1", [work]);
    expect(await about(shop, work)).toEqual(["project.created", "project.status_changed", "project.status_changed"]);
  });

  it("a list made, and a task added, given a person, given another, ticked; none for unticking, taking the person away, or a template", async () => {
    const list = await checklist(shop);
    expect(await about(shop, list)).toEqual(["checklist.created"]);
    const task = await item(shop, list);
    await db.query("update commerce.checklist_items set assigned_to = $2 where id = $1", [task, account]);
    await db.query("update commerce.checklist_items set assigned_to = null where id = $1", [task]);
    await db.query("update commerce.checklist_items set assigned_to = $2 where id = $1", [task, account]);
    await db.query("update commerce.checklist_items set done_at = now() where id = $1", [task]);
    await db.query("update commerce.checklist_items set done_at = null where id = $1", [task]);
    await db.query("update commerce.checklist_items set done_at = now() where id = $1", [task]);
    expect(await about(shop, task)).toEqual(["task.created", "task.assigned", "task.assigned", "task.done", "task.done"]);
    // Added done and with a person: each said at once.
    const born = await id("insert into commerce.checklist_items (store_id, checklist_id, title, assigned_to, done_at) values ($1, $2, 'Born done', $3, now()) returning id", [shop, list, account]);
    expect(await about(shop, born)).toEqual(["task.created", "task.assigned", "task.done"]);
    // A template and its tasks are no work to do.
    const template = await id("insert into commerce.checklists (store_id, title, as_template) values ($1, 'Opening steps', true) returning id", [shop]);
    const step = await item(shop, template);
    await db.query("update commerce.checklist_items set done_at = now() where id = $1", [step]);
    expect([await about(shop, template), await about(shop, step)]).toEqual([[], []]);
  });

  it("are workflows' triggers", async () => {
    for (const trigger of ["project.created", "project.status_changed", "checklist.created", "task.created", "task.assigned", "task.done"]) {
      await db.query(
        "insert into commerce.workflows (store_id, name, trigger, actions) values ($1, $2, $3, '[{\"kind\":\"email_staff\",\"subject\":\"x\",\"text\":\"y\"}]')",
        [shop, `On ${trigger}`, trigger],
      );
    }
    expect(await one("select count(*)::int as n from commerce.workflows where store_id = $1 and trigger like any (array['project.%', 'checklist.%', 'task.%'])", [shop])).toEqual({ n: 6 });
  });
});
