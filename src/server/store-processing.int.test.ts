import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";

import type { Store } from "./stores";

type Row = Record<string, unknown>;

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {} }));

const { storeProcessing } = await import("./store-processing");

/** A store's record of processing (D1034) read from the database: the schedule as kept, the store's country, and the officer it named. */
const run = Date.now().toString(36);
let store: Store;

beforeAll(async () => {
  const slug = `record-${run}`;
  const [request] = await db().execute<Row>(sql`insert into commerce.access_requests (email, name, store_name) values (${`${slug}@example.com`}, 'Test', 'Test') returning id`);
  const [created] = await db().execute<Row>(sql`select commerce.approve_access_request(${String(request.id)}::uuid, ${slug}, 'Test', null) as id`);
  const id = String(created.id);
  const [row] = await db().execute<Row>(sql`select organisation_id from commerce.stores where id = ${id}::uuid`);
  const organisationId = String(row.organisation_id);
  await db().execute(sql`
    insert into commerce.privacy_officers (organisation_id, store_id, name, email) values (${organisationId}::uuid, ${id}::uuid, 'Ombud AS', 'ombud@example.com')`);
  store = {
    id,
    slug,
    organisationId,
    house: false,
    timeZone: "Europe/Stockholm",
    features: ["shop", "sales"],
    details: { legalName: "Test AB", organisationNumber: null, contactEmail: null, postalAddress: null, country: "SE" },
  } as unknown as Store;
}, 60_000);

afterAll(async () => {
  await closeDb();
});

describe("storeProcessing (D1034)", () => {
  it("gives the store's purposes with Sweden's periods and the officer it named", async () => {
    const p = await storeProcessing(store);
    expect(p.country).toBe("SE");
    expect(p.officer).toMatchObject({ name: "Ombud AS", email: "ombud@example.com" });
    const purposes = p.rows.map((r) => r.purpose);
    expect(purposes).toEqual(expect.arrayContaining(["orders", "sales", "bookkeeping", "support"]));
    expect(purposes).not.toContain("platform_service");
    const books = p.rows.find((r) => r.purpose === "bookkeeping")?.keptFor.find((k) => k.kind === "bookkeeping");
    expect(books?.period).toMatchObject({ periodValue: 84, periodUnit: "months", countsFrom: "end_of_year" });
  });

  it("names recordings only where the store may record: the house store, or every store once they are open", async () => {
    const [open] = await db().execute<Row>(sql`select recordings_open from commerce.platform_settings limit 1`);
    const mine = await storeProcessing(store);
    expect(mine.rows.some((r) => r.purpose === "recordings")).toBe(open?.recordings_open === true);
    const house = await storeProcessing({ ...store, house: true });
    expect(house.rows.some((r) => r.purpose === "recordings")).toBe(true);
  });
});
