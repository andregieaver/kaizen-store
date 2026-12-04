import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";

/**
 * A claim link (D932, `src/lib/claim-link.ts`, the route `cart/code/[code]`): the code goes on the browser's cart, made for it when a code
 * the store has is claimed first and waiting there for what is added; a code the store does not have makes no cart; and the builder offers
 * the store's shared codes only.
 */

type Row = Record<string, unknown>;

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => new Headers(),
}));

const { changeLine, getCart } = await import("./cart");
const { claimCartCode, claimCodeChoices } = await import("./claim-codes");
const { getCartCodes } = await import("./discounts");
const { getStore } = await import("./stores");
const { marketIn } = await import("./shop");

const run = Date.now().toString(36);
let storeId: string;
let shop: Parameters<typeof claimCartCode>[0];
let mugVariant: string;

const cartCookies = () => [...jar.keys()].filter((name) => name.startsWith(`cart_${storeId}_`));
const cartCount = async () => Number((await db().execute<Row>(sql`select count(*)::int as n from commerce.carts where store_id = ${storeId}::uuid`))[0].n);

beforeAll(async () => {
  const slug = `claim-${run}`;
  const [request] = await db().execute<Row>(sql`
    insert into commerce.access_requests (email, name, store_name) values (${`${slug}@example.com`}, 'Test', 'Test') returning id
  `);
  const [store] = await db().execute<Row>(sql`select commerce.approve_access_request(${String(request.id)}::uuid, ${slug}, 'Test', null) as id`);
  storeId = String(store.id);
  await db().execute(sql`
    insert into commerce.discount_codes (store_id, code, kind, percent, active, unique_codes) values
      (${storeId}::uuid, 'SOMMER10', 'percent', 10, true, false),
      (${storeId}::uuid, 'VINTER', 'percent', 5, false, false),
      (${storeId}::uuid, 'ENGANGS', 'percent', 15, true, true)
  `);
  const [found] = await db().execute<Row>(sql`
    select v.id from commerce.product_variants v join commerce.products p on p.id = v.product_id
    where p.store_id = ${storeId}::uuid and v.sku = 'DEMO-MUG-WHITE'
  `);
  mugVariant = String(found.id);
  const loaded = (await getStore(slug))!;
  shop = { storeId, market: marketIn(loaded, "no")! };
});

afterAll(async () => {
  await closeDb();
});

describe("claiming a code by a link", () => {
  it("claimed first, the code makes the cart and waits on it, empty", async () => {
    jar.clear();
    expect(await claimCartCode(shop, " sommer 10 ")).toBe("saved");
    expect(cartCookies()).toHaveLength(1);
    expect(await getCartCodes(shop)).toEqual(["SOMMER10"]);
    expect((await getCart(shop)).lines).toEqual([]);
    // Then something is added: the same cart, the code still on it.
    await changeLine(shop, mugVariant, 1, "add");
    expect((await getCart(shop)).lines).toHaveLength(1);
    expect(await getCartCodes(shop)).toEqual(["SOMMER10"]);
  });

  it("a code the store does not have, or text no code could be, makes no cart and writes nothing", async () => {
    jar.clear();
    const before = await cartCount();
    expect(await claimCartCode(shop, "FINNESIKKE")).toBe("none");
    expect(await claimCartCode(shop, "a")).toBe("none");
    expect(await claimCartCode(shop, "<script>")).toBe("none");
    expect(cartCookies()).toHaveLength(0);
    expect(await cartCount()).toBe(before);
  });

  it("with a cart, the code goes beside those there, once; the cart then says whether each applies", async () => {
    jar.clear();
    await changeLine(shop, mugVariant, 1, "add");
    expect(await claimCartCode(shop, "SOMMER10")).toBe("saved");
    expect(await claimCartCode(shop, "sommer10")).toBe("saved");
    // A code the store does not have, on a cart already there: kept like one typed in the cart, which says it is unknown.
    expect(await claimCartCode(shop, "FINNESIKKE")).toBe("saved");
    expect(await getCartCodes(shop)).toEqual(["SOMMER10", "FINNESIKKE"]);
  });

  it("the builder offers the store's shared codes, switched on first: never one of single-use codes", async () => {
    expect(await claimCodeChoices(storeId)).toEqual([
      { code: "SOMMER10", active: true },
      { code: "VINTER", active: false },
    ]);
  });
});
