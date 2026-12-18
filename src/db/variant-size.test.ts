import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { SIZE_MM_MAX } from "@/lib/shipping-limits";

import { createTestDatabase } from "./testing";

/**
 * A variant's own size (D1050), against every migration applied to a real Postgres (PGlite): a width and a height together, each from
 * 1 mm to the limit the product editor shares (`SIZE_MM_MAX`), whether it comes framed said only of a unit with a size, and the check
 * validated after it was added not valid on the hot table. A copy of a store (`duplicate_store()`, `clone_store()`) keeps each
 * variant's size.
 */

let db: PGlite;
let store: string;
let product: string;
let made = 0;

type Size = { width: number | null; height: number | null; framed: boolean | null };

beforeAll(async () => {
  db = await createTestDatabase();
  store = (await db.query<{ id: string }>("insert into commerce.stores (slug, name, country) values ('atelier', 'Atelier', 'NO') returning id")).rows[0].id;
  product = (
    await db.query<{ id: string }>("insert into commerce.products (store_id, handle, tax_code, vat_category) values ($1, 'moon-jar', 'txcd_99999999', 'standard') returning id", [store])
  ).rows[0].id;
});

afterAll(async () => {
  await db.close();
});

const add = (size: Size) => {
  made += 1;
  return db.query<{ id: string }>(
    "insert into commerce.product_variants (store_id, product_id, sku, width_mm, height_mm, framed) values ($1, $2, $3, $4, $5, $6) returning id",
    [store, product, `SIZE-${made}`, size.width, size.height, size.framed],
  );
};
const refused = (size: Size) => expect(add(size)).rejects.toThrow(/product_variants_size/);

describe("a variant's own size (D1050)", () => {
  it("is none until it is given, and then a width and a height together", async () => {
    await add({ width: null, height: null, framed: null });
    await add({ width: 500, height: 700, framed: null });
    await refused({ width: 500, height: null, framed: null });
    await refused({ width: null, height: 700, framed: null });
  });

  it("runs from one millimetre to the limit the editor shares", async () => {
    await add({ width: 1, height: SIZE_MM_MAX, framed: null });
    await refused({ width: 0, height: 700, framed: null });
    await refused({ width: 500, height: -1, framed: null });
    await refused({ width: SIZE_MM_MAX + 1, height: 700, framed: null });
    await refused({ width: 500, height: SIZE_MM_MAX + 1, framed: null });
  });

  it("says framed or not only of a unit with a size", async () => {
    await add({ width: 500, height: 700, framed: true });
    await add({ width: 500, height: 700, framed: false });
    await refused({ width: null, height: null, framed: true });
    await refused({ width: null, height: null, framed: false });
  });

  it("holds a change of a variant to the same rule", async () => {
    const id = (await add({ width: 297, height: 420, framed: true })).rows[0].id;
    await expect(db.query("update commerce.product_variants set width_mm = null where id = $1", [id])).rejects.toThrow(/product_variants_size/);
    await expect(db.query("update commerce.product_variants set width_mm = null, height_mm = null where id = $1", [id])).rejects.toThrow(/product_variants_size/);
    await db.query("update commerce.product_variants set width_mm = null, height_mm = null, framed = null where id = $1", [id]);
  });

  it("goes with its variant into a copy of the store, and into a store made from it as a template", async () => {
    const owner = (await db.query<{ id: string }>("insert into commerce.accounts (email) values ('size-owner@example.com') returning id")).rows[0].id;
    const source = (await db.query<{ id: string }>("insert into commerce.stores (slug, name, country) values ('size-src', 'Source', 'NO') returning id")).rows[0].id;
    await db.query(
      `insert into commerce.markets (store_id, code, currency, default_locale, locales, active)
       select $1, code, currency, default_locale, locales, true from commerce.countries where code = 'NO'`,
      [source],
    );
    const work = (
      await db.query<{ id: string }>("insert into commerce.products (store_id, handle, tax_code, vat_category) values ($1, 'ridge-bowl', 'txcd_99999999', 'standard') returning id", [source])
    ).rows[0].id;
    const variant = async (sku: string, size: Size) =>
      (
        await db.query<{ id: string }>(
          "insert into commerce.product_variants (store_id, product_id, sku, width_mm, height_mm, framed) values ($1, $2, $3, $4, $5, $6) returning id",
          [source, work, sku, size.width, size.height, size.framed],
        )
      ).rows[0].id;
    const framed = await variant("COPY-FRAMED", { width: 500, height: 700, framed: true });
    const bare = await variant("COPY-BARE", { width: 297, height: 420, framed: false });
    const unsaid = await variant("COPY-UNSAID", { width: 1000, height: 1500, framed: null });
    const none = await variant("COPY-NONE", { width: null, height: null, framed: null });

    const sizeIn = async (copy: string, id: string) =>
      (
        await db.query<Size>(
          "select width_mm as width, height_mm as height, framed from commerce.product_variants where store_id = $1 and id = commerce.clone_id($1, $2)",
          [copy, id],
        )
      ).rows[0];
    for (const call of ["select commerce.duplicate_store($1, 'size-copy', 'Copy', $2) as id", "select commerce.clone_store($1, 'size-new', 'New', $2) as id"]) {
      const copy = (await db.query<{ id: string }>(call, [source, owner])).rows[0].id;
      expect(await sizeIn(copy, framed), call).toEqual({ width: 500, height: 700, framed: true });
      expect(await sizeIn(copy, bare), call).toEqual({ width: 297, height: 420, framed: false });
      expect(await sizeIn(copy, unsaid), call).toEqual({ width: 1000, height: 1500, framed: null });
      expect(await sizeIn(copy, none), call).toEqual({ width: null, height: null, framed: null });
    }
    // The original is as it was.
    expect((await db.query<Size>("select width_mm as width, height_mm as height, framed from commerce.product_variants where id = $1", [bare])).rows[0]).toEqual({
      width: 297,
      height: 420,
      framed: false,
    });
  });

  it("is validated: the check added not valid on the hot table holds for every row", async () => {
    const { rows } = await db.query<{ convalidated: boolean }>("select convalidated from pg_constraint where conname = 'product_variants_size'");
    expect(rows).toEqual([{ convalidated: true }]);
  });
});
