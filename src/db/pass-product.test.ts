import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createTestDatabase } from "./testing";

/**
 * A pass (D981), against every migration applied to a real Postgres (PGlite): the kind's check takes it, and its row check (`products_pass`)
 * holds what a pass is: one locked page bought once, from the store itself, delivered as digital content; and it goes on sale without a
 * picture, as a plan does. Its one digital variant is its writer's (`src/server/page-pass.ts`), the only one that reaches a pass.
 */

let db: PGlite;
let store: string;
let counter = 0;

async function one<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T> {
  return (await db.query<T>(sql, params)).rows[0];
}
const rejects = (sql: string, params: unknown[], pattern: RegExp) => expect(db.query(sql, params)).rejects.toThrow(pattern);

/** A product of the kind, with one variant delivered so, made in one transaction (the rules run at its end). */
async function product(kind: string, delivery: string, subscriptionOnly = false): Promise<string> {
  counter += 1;
  const handle = `pass-rule-${counter}`;
  await db.transaction(async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      "insert into commerce.products (store_id, handle, tax_code, kind, delivery, subscription_only) values ($1, $2, 'txcd_10000000', $3, $4, $5) returning id",
      [store, handle, kind, delivery, subscriptionOnly],
    );
    await tx.query("insert into commerce.product_variants (store_id, product_id, sku, delivery) values ($1, $2, $3, $4)", [
      store,
      rows[0].id,
      `PASS-RULE-${counter}`,
      delivery,
    ]);
  });
  return (await one<{ id: string }>("select id from commerce.products where store_id = $1 and handle = $2", [store, handle])).id;
}

beforeAll(async () => {
  db = await createTestDatabase();
  store = (await one<{ id: string }>("insert into commerce.stores (slug, name, country) values ('pass-rules', 'Pass rules', 'NO') returning id")).id;
});

afterAll(async () => {
  await db.close();
});

describe("a pass (D981)", () => {
  it("is a kind a product can be, delivered as digital content", async () => {
    const id = await product("pass", "digital");
    expect((await one<{ kind: string }>("select kind from commerce.products where id = $1", [id])).kind).toBe("pass");
  });

  it("is bought once, never by subscription", async () => {
    await expect(product("pass", "digital", true)).rejects.toThrow(/products_pass/);
    const id = await product("pass", "digital");
    await rejects("update commerce.products set subscription_only = true where id = $1", [id], /products_pass/);
  });

  it("is digital content: a pass that ships or is a service is refused", async () => {
    await expect(product("pass", "physical")).rejects.toThrow(/products_pass/);
    await expect(product("pass", "service")).rejects.toThrow(/products_pass/);
    const id = await product("pass", "digital");
    await rejects("update commerce.products set delivery = 'physical' where id = $1", [id], /products_pass/);
  });

  it("is on sale without a picture, having no page of its own to show one on; goods still need one", async () => {
    const publish = async (id: string) => {
      await db.query("insert into commerce.product_translations (store_id, product_id, locale, title) values ($1, $2, 'nb', 'Brenning')", [store, id]);
      await db.query("update commerce.products set status = 'active' where id = $1", [id]);
    };
    const pass = await product("pass", "digital");
    await publish(pass);
    expect((await one<{ status: string }>("select status from commerce.products where id = $1", [pass])).status).toBe("active");
    await expect(publish(await product("goods", "digital"))).rejects.toThrow(/without a picture/);
  });

  it("leaves a plan's rules as they were", async () => {
    await expect(product("plan", "digital", true)).rejects.toThrow(/plan\.variants/);
    const id = await product("plan", "service", true);
    expect((await one<{ kind: string }>("select kind from commerce.products where id = $1", [id])).kind).toBe("plan");
  });
});
