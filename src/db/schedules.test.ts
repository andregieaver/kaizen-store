import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createInvoiceStore, scalar as q0 } from "./invoice-fixture";
import { createTestDatabase } from "./testing";

/**
 * Changes by the clock and links to share (wave 7 unit F, D340) as the database holds them: a schedule's way back is settled once and only
 * after its publish; a theme's plan names its own store's install; a preview link opens one of its own store's pages or themes, keeps its
 * token's hash and expiry as made (30 days at most) and is revoked once; a version of the look is never changed. A page's comments (D975) belong
 * to its store and, a client's, to a link of the same page, and only their resolving changes.
 */

let db: PGlite;
let store: string;
let other: string;
let page: string;
let otherPage: string;
let custom: string;
let second: string;
let otherInstall: string;
let account: string;

const scalar = <T = unknown>(sql: string, params: unknown[] = []) => q0<T>(db, sql, params);
const rejects = (sql: string, params: unknown[], pattern: RegExp) => expect(db.query(sql, params)).rejects.toThrow(pattern);
const HASH = "a".repeat(64);

beforeAll(async () => {
  db = await createTestDatabase();
  store = await createInvoiceStore(db, "sched-a");
  other = await createInvoiceStore(db, "sched-b");
  page = await scalar<string>("insert into commerce.pages (store_id, type, slug, draft) values ($1, 'page', 'sale', '{}'::jsonb) returning id", [store]);
  otherPage = await scalar<string>("insert into commerce.pages (store_id, type, slug, draft) values ($1, 'page', 'about', '{}'::jsonb) returning id", [other]);
  custom = await scalar<string>("select id from commerce.store_theme_installs where store_id = $1 and live", [store]);
  second = await scalar<string>("insert into commerce.store_theme_installs (store_id, title, look) values ($1, 'Calm', '{}'::jsonb) returning id", [store]);
  otherInstall = await scalar<string>("select id from commerce.store_theme_installs where store_id = $1 and live", [other]);
  account = await scalar<string>("insert into commerce.accounts (email, name) values ('sched@example.com', 'Kari') returning id");
});

afterAll(async () => {
  await db.close();
});

describe("a page's way back", () => {
  it("has a time exactly when it has a state, after the publish", async () => {
    await rejects("insert into commerce.page_schedules (store_id, page_id, publish_at, revert_at) values ($1, $2, now() + interval '1 day', now() + interval '2 days')", [store, page], /page_schedules_revert/);
    await rejects(
      "insert into commerce.page_schedules (store_id, page_id, publish_at, revert_at, revert_status) values ($1, $2, now() + interval '1 day', now(), 'waiting')",
      [store, page],
      /page_schedules_revert/,
    );
  });

  it("runs only after its publish, is settled once, and is fixed once the publish ran", async () => {
    const id = await scalar<string>(
      "insert into commerce.page_schedules (store_id, page_id, publish_at, revert_at, revert_status) values ($1, $2, now() + interval '1 day', now() + interval '2 days', 'waiting') returning id",
      [store, page],
    );
    await rejects("update commerce.page_schedules set revert_status = 'done' where id = $1", [id], /page_schedules\.revert_order/);
    // A publish that did not happen leaves no way back waiting.
    await rejects("update commerce.page_schedules set status = 'failed', done_at = now() where id = $1", [id], /page_schedules\.revert_orphan/);
    await db.query("update commerce.page_schedules set status = 'done', done_at = now(), before_content = '{}'::jsonb, published_hash = 'x' where id = $1", [id]);
    await rejects("update commerce.page_schedules set revert_at = revert_at + interval '1 day' where id = $1", [id], /page_schedules\.revert_fixed/);
    await rejects("update commerce.page_schedules set published_hash = 'y' where id = $1", [id], /page_schedules\.revert_fixed/);
    await db.query("update commerce.page_schedules set revert_status = 'done', reverted_at = now() where id = $1", [id]);
    await rejects("update commerce.page_schedules set revert_status = 'waiting' where id = $1", [id], /page_schedules\.revert_settled/);
  });

  it("waits once a page", async () => {
    await db.query(
      "insert into commerce.page_schedules (store_id, page_id, publish_at, status, done_at, revert_at, revert_status) values ($1, $2, now() - interval '1 hour', 'done', now(), now() + interval '1 day', 'waiting')",
      [store, page],
    );
    await rejects(
      "insert into commerce.page_schedules (store_id, page_id, publish_at, status, done_at, revert_at, revert_status) values ($1, $2, now() - interval '1 hour', 'done', now(), now() + interval '2 days', 'waiting')",
      [store, page],
      /page_schedules_one_revert_idx/,
    );
  });
});

describe("a theme's plan", () => {
  it("names one of its own store's installs and starts waiting", async () => {
    await rejects("insert into commerce.theme_schedules (store_id, install_id, live_at) values ($1, $2, now())", [store, otherInstall], /theme_schedules\.install/);
    await rejects("insert into commerce.theme_schedules (store_id, install_id, live_at, status) values ($1, $2, now(), 'done')", [store, second], /theme_schedules\.new/);
    await rejects("insert into commerce.theme_schedules (store_id, install_id, live_at, revert_at) values ($1, $2, now(), now() + interval '1 day')", [store, second], /theme_schedules\.new/);
  });

  it("waits once a store, writes the theme before when it runs, and is settled once", async () => {
    const id = await scalar<string>(
      "insert into commerce.theme_schedules (store_id, install_id, live_at, revert_at, revert_status, scheduled_by) values ($1, $2, now(), now() + interval '1 day', 'waiting', $3) returning id",
      [store, second, account],
    );
    await rejects("insert into commerce.theme_schedules (store_id, install_id, live_at) values ($1, $2, now())", [store, second], /theme_schedules_one_waiting_idx/);
    await rejects("update commerce.theme_schedules set before_install_id = $2 where id = $1", [id, otherInstall], /theme_schedules\.before/);
    await rejects("update commerce.theme_schedules set install_id = $2 where id = $1", [id, custom], /theme_schedules\.fixed/);
    await db.query("update commerce.theme_schedules set status = 'done', done_at = now(), before_install_id = $2 where id = $1", [id, custom]);
    await rejects("update commerce.theme_schedules set before_install_id = $2 where id = $1", [id, second], /theme_schedules\.before/);
    await rejects("update commerce.theme_schedules set status = 'cancelled' where id = $1", [id], /theme_schedules\.settled/);
    await db.query("update commerce.theme_schedules set revert_status = 'failed', revert_problem = 'x', reverted_at = now() where id = $1", [id]);
    await rejects("update commerce.theme_schedules set revert_status = 'done' where id = $1", [id], /theme_schedules\.revert_settled/);
  });

  it("keeps its record when its theme is removed", async () => {
    const third = await scalar<string>("insert into commerce.store_theme_installs (store_id, title, look) values ($1, 'Bold', '{}'::jsonb) returning id", [store]);
    const id = await scalar<string>("insert into commerce.theme_schedules (store_id, install_id, live_at) values ($1, $2, now() + interval '1 day') returning id", [store, third]);
    await db.query("delete from commerce.store_theme_installs where id = $1", [third]);
    expect(await scalar<string | null>("select install_id from commerce.theme_schedules where id = $1", [id])).toBeNull();
  });
});

describe("a preview link", () => {
  const insert = (storeId: string, pageId: string | null, installId: string | null, hash: string, days = "7 days") =>
    db.query(
      `insert into commerce.preview_links (store_id, page_id, install_id, token_hash, expires_at, created_by) values ($1, $2, $3, $4, now() + interval '${days}', $5) returning id`,
      [storeId, pageId, installId, hash, account],
    );

  it("opens one of its own store's pages or installed themes, never both, never another's", async () => {
    await rejects("insert into commerce.preview_links (store_id, page_id, token_hash, expires_at) values ($1, $2, $3, now() + interval '1 day')", [store, otherPage, "b".repeat(64)], /preview_links/);
    await expect(insert(store, null, otherInstall, "c".repeat(64))).rejects.toThrow(/preview_links\.install/);
    await expect(insert(store, page, second, "d".repeat(64))).rejects.toThrow(/preview_links_target/);
    await expect(insert(store, null, null, "d".repeat(64))).rejects.toThrow(/preview_links_target/);
    const header = await scalar<string>("insert into commerce.pages (store_id, type, slug, draft) values ($1, 'header', 'top', '{}'::jsonb) returning id", [store]);
    await expect(insert(store, header, null, "e".repeat(64))).rejects.toThrow(/preview_links\.page/);
  });

  it("keeps a hash, never a token, and works 30 days at most", async () => {
    await expect(insert(store, page, null, "pv_not-a-hash")).rejects.toThrow(/preview_links_token/);
    await expect(insert(store, page, null, "f".repeat(64), "31 days")).rejects.toThrow(/preview_links_expiry/);
    await insert(store, page, null, HASH, "30 days");
    await expect(insert(store, null, second, HASH)).rejects.toThrow(/preview_links_token_idx/);
  });

  it("stays as it was made, and is revoked once for good", async () => {
    const id = await scalar<string>("select id from commerce.preview_links where token_hash = $1", [HASH]);
    await rejects("update commerce.preview_links set expires_at = expires_at + interval '1 day' where id = $1", [id], /preview_links\.fixed/);
    await rejects("update commerce.preview_links set page_id = null, install_id = $2 where id = $1", [id, second], /preview_links\.fixed/);
    await db.query("update commerce.preview_links set revoked_at = now(), revoked_by = $2 where id = $1", [id, account]);
    await rejects("update commerce.preview_links set revoked_at = null where id = $1", [id], /preview_links\.revoked/);
  });

  it("goes with its page and its theme", async () => {
    const gone = await scalar<string>("insert into commerce.pages (store_id, type, slug, draft) values ($1, 'article', 'gone', '{}'::jsonb) returning id", [store]);
    await insert(store, gone, null, "1".repeat(64));
    await db.query("delete from commerce.pages where id = $1", [gone]);
    expect(await scalar<number>("select count(*)::int from commerce.preview_links where token_hash = $1", ["1".repeat(64)])).toBe(0);
  });
});

describe("a page's comments (D975)", () => {
  const comment = (storeId: string | null, pageId: string, over: { author?: string | null; guest?: string | null; link?: string | null; body?: string; block?: string | null } = {}) =>
    db.query<{ id: string }>(
      "insert into commerce.page_comments (store_id, page_id, block_id, body, author_id, guest_name, link_id) values ($1, $2, $3, $4, $5, $6, $7) returning id",
      [storeId, pageId, over.block ?? null, over.body ?? "Bigger picture, please.", over.author === undefined ? account : over.author, over.guest ?? null, over.link ?? null],
    );
  const linkTo = async (pageId: string, hash: string) =>
    scalar<string>(
      "insert into commerce.preview_links (store_id, page_id, token_hash, expires_at, created_by) values ($1, $2, $3, now() + interval '7 days', $4) returning id",
      [store, pageId, hash, account],
    );

  it("belongs to its page's store, and Kaizena Flow's own pages to none", async () => {
    await expect(comment(other, page)).rejects.toThrow(/page_comments\.page/);
    await expect(comment(null, page)).rejects.toThrow(/page_comments\.page/);
    const own = await scalar<string>("insert into commerce.pages (store_id, type, slug, draft) values (null, 'page', 'd975-own', '{}'::jsonb) returning id");
    await comment(null, own, { block: "row-1" });
    await expect(comment(store, own)).rejects.toThrow(/page_comments\.page/);
  });

  it("is a team member's, or a named client's through a link to the same page", async () => {
    const link = await linkTo(page, "7".repeat(64));
    await comment(store, page, { author: null, guest: "Ola", link });
    await expect(comment(store, page, { author: null, guest: "Ola" })).rejects.toThrow(/page_comments\.who/);
    await expect(comment(store, page, { author: null, link })).rejects.toThrow(/page_comments\.who/);
    await expect(comment(store, page, { author: null })).rejects.toThrow(/page_comments\.who/);
    await expect(comment(store, page, { guest: "Ola", link })).rejects.toThrow(/page_comments.who/);
    const elsewhere = await scalar<string>("insert into commerce.pages (store_id, type, slug, draft) values ($1, 'page', 'd975-other', '{}'::jsonb) returning id", [store]);
    await expect(comment(store, elsewhere, { author: null, guest: "Ola", link })).rejects.toThrow(/page_comments\.link/);
  });

  it("holds its words and a part's id within bounds", async () => {
    await expect(comment(store, page, { body: "   " })).rejects.toThrow(/page_comments_body/);
    await expect(comment(store, page, { body: "x".repeat(2001) })).rejects.toThrow(/page_comments_body/);
    await expect(comment(store, page, { block: "not an id!" })).rejects.toThrow(/page_comments_block/);
    await expect(comment(store, page, { author: null, guest: "x".repeat(81), link: await linkTo(page, "8".repeat(64)) })).rejects.toThrow(/page_comments_guest/);
  });

  it("changes only by being resolved and reopened, and keeps its words when its writer or link goes", async () => {
    const link = await linkTo(page, "9".repeat(64));
    const { rows } = await comment(store, page, { author: null, guest: "Kari", link, block: "b1" });
    const id = rows[0].id;
    await rejects("update commerce.page_comments set body = 'Changed' where id = $1", [id], /page_comments\.fixed/);
    await rejects("update commerce.page_comments set block_id = 'b2' where id = $1", [id], /page_comments\.fixed/);
    await rejects("update commerce.page_comments set author_id = $2, guest_name = null, link_id = null where id = $1", [id, account], /page_comments\.fixed/);
    await rejects("update commerce.page_comments set resolved_by = $2 where id = $1", [id, account], /page_comments_resolved/);
    await db.query("update commerce.page_comments set resolved_at = now(), resolved_by = $2 where id = $1", [id, account]);
    await db.query("update commerce.page_comments set resolved_at = null, resolved_by = null where id = $1", [id]);
    await db.query("delete from commerce.preview_links where id = $1", [link]);
    expect(await scalar<string | null>("select link_id from commerce.page_comments where id = $1", [id])).toBeNull();
    expect(await scalar<string>("select body from commerce.page_comments where id = $1", [id])).toBe("Bigger picture, please.");
  });

  it("goes with its page", async () => {
    const gone = await scalar<string>("insert into commerce.pages (store_id, type, slug, draft) values ($1, 'page', 'd975-gone', '{}'::jsonb) returning id", [store]);
    await comment(store, gone);
    await db.query("delete from commerce.pages where id = $1", [gone]);
    expect(await scalar<number>("select count(*)::int from commerce.page_comments where page_id = $1", [gone])).toBe(0);
  });
});

describe("a version of the look", () => {
  it("is the theme as kept, never changed; only an account deleted since is let go of", async () => {
    const id = await scalar<string>("insert into commerce.look_versions (store_id, kind, theme, created_by) values ($1, 'design', '{\"base\":\"minimal\"}'::jsonb, $2) returning id", [store, account]);
    await rejects("insert into commerce.look_versions (store_id, kind, theme) values ($1, 'other', '{}'::jsonb)", [store], /look_versions_kind/);
    await rejects("insert into commerce.look_versions (store_id, kind, theme) values ($1, 'design', '[]'::jsonb)", [store], /look_versions_theme/);
    await rejects("update commerce.look_versions set theme = '{}'::jsonb where id = $1", [id], /look_versions\.fixed/);
    await rejects("update commerce.look_versions set kind = 'theme_tab' where id = $1", [id], /look_versions\.fixed/);
    await db.query("update commerce.look_versions set created_by = null where id = $1", [id]);
  });
});

describe("a gift link (D992)", () => {
  const give = (owner: string | null, target: string, hash: string, ends = "30 days") =>
    db.query<{ id: string }>(
      `insert into commerce.page_gifts (store_id, page_id, token_hash, expires_at, created_by) values ($1, $2, $3, now() + interval '${ends}', $4) returning id`,
      [owner, target, hash, account],
    );

  it("opens one of its own site's pages or articles, kept as a hash, for a year at most", async () => {
    await expect(give(store, otherPage, "1".repeat(64))).rejects.toThrow(/page_gifts\.page|page_gifts_store_page_fk/);
    await expect(give(null, page, "1".repeat(64))).rejects.toThrow(/page_gifts\.page/);
    const header = await scalar<string>("insert into commerce.pages (store_id, type, slug, draft) values ($1, 'header', 'd992-head', '{}'::jsonb) returning id", [store]);
    await expect(give(store, header, "1".repeat(64))).rejects.toThrow(/page_gifts\.page/);
    await expect(give(store, page, "gf_not-a-hash")).rejects.toThrow(/page_gifts_token/);
    await expect(give(store, page, "1".repeat(64), "367 days")).rejects.toThrow(/page_gifts_expiry/);
    await give(store, page, "1".repeat(64), "365 days");
    await expect(give(store, page, "1".repeat(64))).rejects.toThrow(/page_gifts_token_idx/);
    // Kaizena Flow's own pages (no store) are given the same way.
    const own = await scalar<string>("insert into commerce.pages (store_id, type, slug, draft) values (null, 'article', 'd992-own', '{}'::jsonb) returning id");
    await give(null, own, "2".repeat(64));
    await expect(give(store, own, "3".repeat(64))).rejects.toThrow(/page_gifts\.page|page_gifts_store_page_fk/);
  });

  it("stays as made: only its opens grow and it is stopped once", async () => {
    const id = (await give(store, page, "4".repeat(64))).rows[0].id;
    await rejects("insert into commerce.page_gifts (store_id, page_id, token_hash, expires_at, opens) values ($1, $2, $3, now() + interval '1 day', 2)", [store, page, "5".repeat(64)], /page_gifts\.new/);
    await rejects("update commerce.page_gifts set expires_at = expires_at + interval '1 day' where id = $1", [id], /page_gifts\.fixed/);
    await rejects("update commerce.page_gifts set token_hash = $2 where id = $1", [id, "6".repeat(64)], /page_gifts\.fixed/);
    await db.query("update commerce.page_gifts set opens = opens + 1 where id = $1", [id]);
    await rejects("update commerce.page_gifts set opens = 0 where id = $1", [id], /page_gifts\.opens/);
    await rejects("update commerce.page_gifts set revoked_by = $2 where id = $1", [id, account], /page_gifts\.revoked/);
    await db.query("update commerce.page_gifts set revoked_at = now(), revoked_by = $2 where id = $1", [id, account]);
    await rejects("update commerce.page_gifts set revoked_at = null where id = $1", [id], /page_gifts\.revoked/);
    // An account deleted since is let go of.
    await db.query("update commerce.page_gifts set created_by = null, revoked_by = null where id = $1", [id]);
    expect(await scalar<number>("select opens from commerce.page_gifts where id = $1", [id])).toBe(1);
  });

  it("goes with its page", async () => {
    const gone = await scalar<string>("insert into commerce.pages (store_id, type, slug, draft) values ($1, 'article', 'd992-gone', '{}'::jsonb) returning id", [store]);
    await give(store, gone, "7".repeat(64));
    await db.query("delete from commerce.pages where id = $1", [gone]);
    expect(await scalar<number>("select count(*)::int from commerce.page_gifts where page_id = $1", [gone])).toBe(0);
  });
});
