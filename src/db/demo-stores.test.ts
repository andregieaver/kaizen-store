import { readFileSync } from "node:fs";
import path from "node:path";

import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createTestDatabase } from "./testing";

/**
 * Demo stores (D1045): a store a platform admin marks `demo` is left out of the platform's figures and the owner's total across stores. Only
 * an owner's store can be one (a template, a theme's starter, a sandbox or Kaizena Flow's own store is left out already), and the one-time
 * marking names the stores the owner listed as demos, never the four real ones.
 */

const MARK = readFileSync(path.join(process.cwd(), "supabase", "migrations", "20261217135743_mark_demo_stores.sql"), "utf8");

let db: PGlite;

type Row = Record<string, unknown>;
const one = async <T = Row>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0];
const store = (slug: string, extra = "") =>
  one<{ id: string }>(`insert into commerce.stores (slug, name, country${extra ? `, ${extra.split("=")[0]}` : ""}) values ($1, $1, 'NO'${extra ? `, ${extra.split("=")[1]}` : ""}) returning id`, [slug]).then((r) => r.id);
const demoOf = (slug: string) => one<{ demo: boolean }>("select demo from commerce.stores where slug = $1", [slug]).then((r) => r.demo);

beforeAll(async () => {
  db = await createTestDatabase();
});

afterAll(async () => {
  await db?.close();
});

describe("demo stores (D1045)", () => {
  it("starts every store as real", async () => {
    await store("a-real-shop");
    expect(await demoOf("a-real-shop")).toBe(false);
  });

  it("lets an owner's store be marked a demo and real again", async () => {
    const id = await store("a-try-out");
    await db.query("update commerce.stores set demo = true where id = $1", [id]);
    expect(await demoOf("a-try-out")).toBe(true);
    await db.query("update commerce.stores set demo = false where id = $1", [id]);
    expect(await demoOf("a-try-out")).toBe(false);
  });

  // A sandbox is made only by make_sandbox() (`stores.sandbox_fixed`); the same check holds it.
  it("never marks a template, a starter or Kaizena Flow's own store", async () => {
    for (const [slug, kind] of [
      ["a-template-kind", "is_template=true"],
      ["a-starter-kind", "starter=true"],
    ] as const) {
      const id = await store(slug, kind);
      await expect(db.query("update commerce.stores set demo = true where id = $1", [id])).rejects.toThrow(/stores_demo_kind/);
    }
    const house = (await one<{ id: string }>("select id from commerce.stores where house"))?.id ?? (await store("the-house-kind", "house=true"));
    await expect(db.query("update commerce.stores set demo = true where id = $1", [house])).rejects.toThrow(/stores_demo_kind/);
  });

  it("marks the stores the owner named as demos, and leaves the real ones", async () => {
    for (const slug of ["test-store", "dev", "dev-store-2", "human-web", "kaizenalabs", "kaizena-life"]) await store(slug);
    await db.exec(MARK);
    expect(await demoOf("test-store")).toBe(true);
    expect(await demoOf("dev")).toBe(true);
    expect(await demoOf("dev-store-2")).toBe(true);
    expect(await demoOf("human-web")).toBe(false);
    expect(await demoOf("kaizenalabs")).toBe(false);
    expect(await demoOf("kaizena-life")).toBe(false);
  });
});
