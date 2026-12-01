import { describe, expect, it } from "vitest";

import { parseCsv } from "./csv";
import type { MappedBatch, SourceField, SourceProduct } from "./field-mapping";
import { COPY_PROBLEMS_KEPT, SYNC_EVERY_MINUTES, batchFile, canonicalProduct, copyFingerprint, copyRunning, syncDue, copyStateSchema, filesOf, knownOf, newCopy, withProblems } from "./inriver-copy";

const FIELDS: SourceField[] = [{ id: "ItemSKU", level: "variant", type: "text", label: "SKU", localized: false, choices: undefined }];
const product = (id: string, skus: string[]): SourceProduct => ({ id, values: {}, variants: skus.map((sku, i) => ({ id: `${id}-${i}`, values: { ItemSKU: sku } })) });

describe("a copy's state", () => {
  it("starts reading, with its products and fields, and is what the column keeps", () => {
    const state = newCopy([1, 2, 3], FIELDS, new Date("2026-12-01T12:00:00Z"));
    expect(state).toMatchObject({ status: "reading", offset: 0, ids: [1, 2, 3], current: null, pending: [], problemCount: 0 });
    expect(copyStateSchema.parse(JSON.parse(JSON.stringify(state)))).toEqual(state);
    expect(copyRunning(state)).toBe(true);
    expect(copyRunning({ ...state, status: "done" })).toBe(false);
    expect(copyRunning(null)).toBe(false);
  });

  it("keeps problems up to its room and counts them all", () => {
    const many = Array.from({ length: COPY_PROBLEMS_KEPT + 5 }, (_, i) => ({ code: "value.unreadable", product: String(i) }));
    const state = withProblems(newCopy([], FIELDS, new Date()), many);
    expect(state.problems).toHaveLength(COPY_PROBLEMS_KEPT);
    expect(state.problemCount).toBe(COPY_PROBLEMS_KEPT + 5);
  });
});

describe("a batch as the import's file", () => {
  const batch: MappedBatch = {
    mode: "create",
    columns: new Set(["title", "sku", "handle", "status"]),
    rows: [
      { row: 2, v: { handle: "boot", title: "=cmd", sku: "B-1", status: "draft" } },
      { row: 3, v: { handle: "boot", sku: "B-2" } },
    ],
    products: ["100"],
    handles: { "100": "boot" },
  };

  it("has the handle first, the rest sorted, a formula escaped, and a blank cell where a row has none", () => {
    const { rows } = parseCsv(batchFile(batch));
    expect(rows[0]).toEqual(["handle", "sku", "status", "title", "variant_id"]);
    expect(rows[1].slice(0, 3)).toEqual(["boot", "B-1", "draft"]);
    expect(rows[1][3]).not.toBe("=cmd");
    expect(rows[2]).toEqual(["boot", "B-2", "", "", ""]);
  });

  it("names each product it holds with its handle, new or known", () => {
    const update: MappedBatch = { ...batch, mode: "update", products: ["200"], handles: {} };
    const files = filesOf([batch, update], new Map([["200", { handle: "old-boot", variants: new Map() }]]), (i) => `store/uuid/f-${i}.csv`);
    expect(files.map((f) => f.file)).toEqual([
      { path: "store/uuid/f-0.csv", mode: "create", entities: { "100": "boot" }, hashes: {} },
      { path: "store/uuid/f-1.csv", mode: "update", entities: { "200": "old-boot" }, hashes: {} },
    ]);
  });
});

describe("a product's content hash and when a sync is due", () => {
  it("reads the same for the same content in any key order, and differs for another mapping", () => {
    const a = canonicalProduct({ id: "1", values: { b: 1, a: { sv: "x", en: "y" } }, variants: [] }, { v: 1 });
    const b = canonicalProduct({ variants: [], values: { a: { en: "y", sv: "x" }, b: 1 }, id: "1" }, { v: 1 });
    expect(a).toBe(b);
    expect(canonicalProduct({ id: "1", values: {}, variants: [] }, { v: 2 })).not.toBe(canonicalProduct({ id: "1", values: {}, variants: [] }, { v: 1 }));
  });

  it("is due 15 minutes after a copy ended, always while one runs, and never before the first", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    const ended = (minutes: number) => ({ ...newCopy([1], FIELDS, now), status: "done" as const, finishedAt: new Date(now.getTime() - minutes * 60_000).toISOString() });
    expect(syncDue(null, now)).toBe(false);
    expect(syncDue(newCopy([1], FIELDS, now), now)).toBe(true);
    expect(syncDue(ended(SYNC_EVERY_MINUTES - 1), now)).toBe(false);
    expect(syncDue(ended(SYNC_EVERY_MINUTES), now)).toBe(true);
  });
});

describe("which store product a PIM product is", () => {
  const store = {
    linked: new Map<string, string | null>([
      ["1", "linked-boot"],
      ["2", null],
    ]),
    skuOwners: new Map([
      ["a-1", "own-boot"],
      ["b-1", "own-bag"],
    ]),
  };

  it("is the linked one, the one under its SKUs, or none; a deleted one is skipped; SKUs on two products are a problem", () => {
    const r = knownOf([product("1", ["X"]), product("2", ["Y"]), product("3", ["A-1", "Z"]), product("4", ["A-1", "B-1"]), product("5", ["NEW"])], store, "ItemSKU");
    expect([...r.known].map(([id, k]) => [id, k.handle])).toEqual([
      ["1", "linked-boot"],
      ["3", "own-boot"],
    ]);
    expect(r.skipped).toEqual(["2"]);
    expect(r.problems).toEqual([{ code: "product.sku_in_two_products", product: "4" }]);
  });
});

describe("a copy's fingerprint", () => {
  it("changes when what the page shows changes, and is null without a copy", () => {
    const state = newCopy([1, 2], FIELDS, new Date("2026-12-01T12:00:00Z"));
    expect(copyFingerprint(null)).toBeNull();
    expect(copyFingerprint(state)).toBe(copyFingerprint({ ...state, leaseUntil: "2026-12-01T12:01:00Z" }));
    expect(copyFingerprint({ ...state, offset: 1 })).not.toBe(copyFingerprint(state));
    expect(copyFingerprint({ ...state, status: "done" })).not.toBe(copyFingerprint(state));
  });
});
