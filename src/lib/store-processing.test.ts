import { describe, expect, it } from "vitest";

import { PURPOSES, type PurposeKey } from "./personal-purposes";
import { RETENTION_SEED } from "./retention";
import { storeRecord, storeUsesPurpose } from "./store-processing";

const TODAY = "2026-12-16";
const purposes = (features: string[], recordings = false, country: string | null = "NO") =>
  storeRecord({ features, recordings }, country, TODAY, RETENTION_SEED).map((r) => r.purpose);

describe("a store's record of processing (D1034)", () => {
  it("holds only the store's own purposes, never Kaizena Flow's", () => {
    const all = purposes(["shop", "business", "sales", "courses", "projects"], true);
    for (const p of all) expect(PURPOSES[p].controller, p).toBe("store");
    const stores = (Object.keys(PURPOSES) as PurposeKey[]).filter((p) => PURPOSES[p].controller === "store");
    expect(all).toEqual(stores);
  });

  it("gives a website what every store does, and no orders, accounts or programmes", () => {
    const site = purposes([]);
    expect(site).toEqual(expect.arrayContaining(["bookkeeping", "marketing", "consent_records", "support", "analytics", "security", "privacy_rights"]));
    for (const p of ["orders", "consumer_rights", "account", "programmes", "business_customers", "sales", "recordings"] as const) expect(site, p).not.toContain(p);
  });

  it("follows the features: a shop sells, Deals follows sales, courses keep accounts", () => {
    expect(purposes(["shop"])).toEqual(expect.arrayContaining(["orders", "consumer_rights", "account", "programmes"]));
    expect(purposes(["sales"])).toContain("sales");
    expect(purposes(["courses"])).toContain("account");
    expect(purposes(["business"])).toContain("business_customers");
    expect(storeUsesPurpose("recordings", { features: ["shop"], recordings: false })).toBe(false);
    expect(storeUsesPurpose("recordings", { features: [], recordings: true })).toBe(true);
  });

  it("says how long each kind is kept in the store's country", () => {
    const rows = storeRecord({ features: ["shop"], recordings: false }, "NO", TODAY, RETENTION_SEED);
    const books = rows.find((r) => r.purpose === "bookkeeping")?.keptFor.find((k) => k.kind === "bookkeeping");
    expect(books?.period).toEqual({ periodValue: 60, periodUnit: "months", countsFrom: "end_of_year" });
    expect(books?.source).toMatch(/Bokføringsloven/);
    const support = rows.find((r) => r.purpose === "support")?.keptFor.map((k) => k.kind);
    expect(support).toContain("form_submissions");
    expect(rows.find((r) => r.purpose === "marketing")?.keptFor).toEqual([]);
  });

  it("reads another country's bookkeeping period, and the default one without a country", () => {
    const period = (country: string | null) =>
      storeRecord({ features: [], recordings: false }, country, TODAY, RETENTION_SEED)
        .find((r) => r.purpose === "bookkeeping")
        ?.keptFor.find((k) => k.kind === "bookkeeping")?.period.periodValue;
    expect(period("NO")).toBe(60);
    expect(period("SE")).toBe(84);
    expect(period(null)).toBeGreaterThanOrEqual(60);
  });
});
