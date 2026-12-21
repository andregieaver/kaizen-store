import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { VERSION_KINDS } from "@/lib/page-versions";

import { createTestDatabase } from "./testing";

/**
 * What a kept version of a page may say made it (`commerce.page_versions.kind`), against every migration applied to a real Postgres
 * (PGlite): the kinds the code names (`VERSION_KINDS`), the newest of them a showroom's look changed on the live site (D1067), and no
 * other. A kind the code learns without a migration would fail every save that keeps one: this fails first.
 */

let db: PGlite;
let page: string;

beforeAll(async () => {
  db = await createTestDatabase();
  const body = JSON.stringify({ title: "Show", rows: [] });
  const made = await db.query<{ id: string }>("insert into commerce.pages (type, slug, draft, published, published_at) values ('page', 'version-kinds', $1::jsonb, $1::jsonb, now()) returning id", [body]);
  page = made.rows[0].id;
});

afterAll(async () => {
  await db.close();
});

const keep = (kind: string) => db.query("insert into commerce.page_versions (page_id, kind, content) values ($1, $2, '{}'::jsonb)", [page, kind]);

describe("what made a page's version (commerce.page_versions.kind)", () => {
  it("takes every kind the code names, a showroom's look changed on the site among them", async () => {
    expect(VERSION_KINDS).toContain("site_showroom");
    for (const kind of VERSION_KINDS) await keep(kind);
    const { rows } = await db.query<{ kind: string }>("select kind from commerce.page_versions where page_id = $1", [page]);
    expect(rows.map((row) => row.kind).sort()).toEqual([...VERSION_KINDS].sort());
  });

  it("refuses a kind nobody named", async () => {
    await expect(keep("site_layout")).rejects.toThrow(/page_versions_kind/);
    await expect(keep("")).rejects.toThrow(/page_versions_kind/);
  });
});
