import { describe, expect, it } from "vitest";

import {
  checkMapping,
  mappingFromChoices,
  mapProducts,
  mappingSchema,
  matchLocales,
  newHandle,
  parseModelAnswer,
  parseTargetId,
  proposeMapping,
  readNumber,
  targetChoices,
  targetId,
  type Known,
  type MapInput,
  type MappedBatch,
  type Mapping,
  type MappingRow,
  type SourceField,
  type SourceProduct,
} from "./field-mapping";
import { DEFAULT_IMPORT_OPTIONS, planImport } from "./product-import";
import type { NeutralFile } from "./product-csv";
import { VARIANT_IDS, boot, context, env, snapshotOf } from "./product-csv-test-support";

const ctx = context(); // nb-NO (main), sv-SE, en-GB; markets NO and SE; fields material (text), season (select), shade (variant text)

// An inRiver-like model: a Product with localized texts and a CVL, Items with SKU, EAN, colour, size and a weight in kilos.
const COLOURS = [
  { key: "BLK", words: { nb: "Svart", "sv-SE": "Svart", en: "Black" } },
  { key: "BRN", words: { nb: "Brun", "sv-SE": "Brun", en: "Brown" } },
];
const FIELDS: SourceField[] = [
  { id: "ProductName", level: "product", type: "text", label: { en: "Name" }, localized: true },
  { id: "ProductDescription", level: "product", type: "html", label: { en: "Long description" }, localized: true },
  { id: "ProductMaterial", level: "product", type: "text", label: { en: "Material", nb: "Materiale" }, localized: true },
  { id: "ProductSeason", level: "product", type: "choice", label: { en: "Season" }, localized: false, choices: [{ key: "summer", words: { en: "Summer" } }, { key: "winter", words: { en: "Winter" } }] },
  { id: "ProductCareInstructions", level: "product", type: "text", label: { en: "Care instructions" }, localized: true },
  { id: "ItemSKU", level: "variant", type: "text", label: { en: "SKU" }, localized: false },
  { id: "ItemEAN", level: "variant", type: "text", label: { en: "EAN" }, localized: false },
  { id: "ItemColor", level: "variant", type: "choice", label: { en: "Colour", nb: "Farge" }, localized: false, choices: COLOURS },
  { id: "ItemSize", level: "variant", type: "text", label: { en: "Size", nb: "Størrelse" }, localized: false },
  { id: "ItemWeightKg", level: "variant", type: "number", label: { en: "Weight (kg)" }, localized: false },
  { id: "ItemPrice", level: "variant", type: "number", label: { en: "Price" }, localized: false },
  { id: "ItemOrigin", level: "variant", type: "choice", label: { en: "Country of origin" }, localized: false, choices: [{ key: "PT", words: { en: "Portugal" } }] },
];

const BOOT: SourceProduct = {
  id: "1001",
  values: {
    ProductName: { nb: "Vinterstøvel", "sv-SE": "Vinterkänga", en: "Winter boot" },
    ProductDescription: { nb: "<p>Varm og <b>solid</b>.</p><ul><li>Fôret</li></ul>", "sv-SE": "<p>Varm.</p>", en: "<p>Warm.</p>" },
    ProductMaterial: { nb: "Skinn", en: "Leather" },
    ProductSeason: "winter",
    ProductCareInstructions: { en: "Wipe clean." },
  },
  variants: [
    { id: "2001", values: { ItemSKU: "BOOT-BLK-42", ItemEAN: "7041234567890", ItemColor: "BLK", ItemSize: "42", ItemWeightKg: 1.4, ItemPrice: 1249, ItemOrigin: "PT" } },
    { id: "2002", values: { ItemSKU: "BOOT-BLK-43", ItemEAN: "7041234567906", ItemColor: "BLK", ItemSize: "43", ItemWeightKg: "1,45", ItemPrice: 1249, ItemOrigin: "PT" } },
    { id: "2003", values: { ItemSKU: "BOOT-BRN-42", ItemEAN: null, ItemColor: "BRN", ItemSize: "42", ItemWeightKg: 1.4, ItemPrice: 1299, ItemOrigin: "PT" } },
  ],
  pictures: [{ url: "https://pim.example/r/1.jpg", alt: { nb: "Fra siden" } }, { url: "https://pim.example/r/2.jpg" }, { url: "https://pim.example/r/3.jpg" }, { url: "https://pim.example/r/4.jpg" }],
  categories: [["Sko", "Støvler"]],
};

const LOCALES = { nb: "nb-NO", "sv-SE": "sv-SE", en: "en-GB" };
const row = (source: string, target: MappingRow["target"], extra: Partial<MappingRow> = {}): MappingRow => ({ source, target, owner: "source", ...extra });
const MAPPING: Mapping = {
  version: 1,
  locales: LOCALES,
  pictures: "source",
  categories: "source",
  rows: [
    row("ProductName", { kind: "text", column: "title" }),
    row("ProductDescription", { kind: "text", column: "description" }, { convert: [{ kind: "html_to_text" }] }),
    row("ProductMaterial", { kind: "field", entity: "product", name: "material" }),
    row("ProductSeason", { kind: "field", entity: "product", name: "season" }),
    row("ItemSKU", { kind: "variant", column: "sku" }),
    row("ItemEAN", { kind: "variant", column: "gtin" }),
    row("ItemWeightKg", { kind: "variant", column: "weight_grams" }, { convert: [{ kind: "unit", from: "kg", to: "g" }] }),
    row("ItemOrigin", { kind: "variant", column: "origin_country" }),
    row("ItemColor", { kind: "option" }),
    row("ItemSize", { kind: "option", name: "Size" }),
  ],
};

const input = (over: Partial<MapInput> = {}): MapInput => ({
  mapping: MAPPING,
  fields: FIELDS,
  products: [BOOT],
  ctx,
  known: new Map(),
  takenHandles: new Set(),
  ...over,
});

const asFile = (b: MappedBatch): NeutralFile => ({ format: "kaizen", columns: b.columns, rows: b.rows, ignored: [], findings: [] });
const plan = (b: MappedBatch, stored = [] as ReturnType<typeof boot>[]) =>
  planImport(asFile(b), snapshotOf(stored), env(ctx, { options: { ...DEFAULT_IMPORT_OPTIONS, mode: b.mode === "create" ? "create" : "update" } }));
const errors = (p: ReturnType<typeof plan>) => [...p.fileFindings.map((f) => f.finding), ...p.products.flatMap((x) => x.findings)].filter((f) => f.severity === "error");

const KNOWN_BOOT: Known = { handle: "winter-boot", variants: new Map([["2001", VARIANT_IDS[0]], ["2002", VARIANT_IDS[1]], ["2003", VARIANT_IDS[2]]]) };

describe("reading numbers from a source", () => {
  it.each([
    ["1.4", 1.4],
    ["1,45", 1.45],
    ["1 234,5", 1234.5],
    ["1.234,5", 1234.5],
    ["1,234.5", 1234.5],
    ["1.234.567", 1234567],
    ["1,234", 1.234],
    ["-3", -3],
    [".5", 0.5],
  ])("%s is %s", (text, n) => expect(readNumber(text)).toBe(n));

  it.each(["", "abc", "1.2.3,4,5", "1,2,3", "12kg", "--1"])("%s is not a number", (text) => expect(readNumber(text)).toBeNull());
});

describe("languages", () => {
  it("matches the same tag first, then the same language where only one fits", () => {
    expect(matchLocales(["nb", "sv-SE", "en", "de"], ["nb-NO", "sv-SE", "en-GB"])).toEqual({ nb: "nb-NO", "sv-SE": "sv-SE", en: "en-GB" });
  });

  it("leaves out a language two of the source's could be", () => {
    expect(matchLocales(["en-US", "en-AU"], ["en-GB"])).toEqual({});
    expect(matchLocales(["en-GB", "en-US"], ["en-GB"])).toEqual({ "en-GB": "en-GB" });
  });
});

describe("checking a mapping", () => {
  const codes = (m: Partial<Mapping>) => checkMapping({ ...MAPPING, ...m }, FIELDS, ctx).map((p) => p.code);

  it("passes the mapping a store would use", () => {
    expect(checkMapping(MAPPING, FIELDS, ctx)).toEqual([]);
  });

  it("refuses an unknown field, a target filled twice, a store field it doesn't have, and no SKU", () => {
    expect(codes({ rows: [...MAPPING.rows, row("Nope", { kind: "tags" })] })).toContain("mapping.field_unknown");
    expect(codes({ rows: [...MAPPING.rows, row("ProductCareInstructions", { kind: "text", column: "title" })] })).toContain("mapping.target_twice");
    expect(codes({ rows: [...MAPPING.rows, row("ProductCareInstructions", { kind: "field", entity: "product", name: "care" })] })).toContain("mapping.target_unknown");
    expect(codes({ rows: MAPPING.rows.filter((r) => targetId(r.target) !== "variant:sku") })).toContain("mapping.sku_unmapped");
  });

  it("refuses a variant's value as the product's, a product field as a choice, and more than three choices", () => {
    expect(codes({ rows: [...MAPPING.rows, row("ItemSize", { kind: "text", column: "seo_title" })] })).toContain("mapping.level_mismatch");
    expect(codes({ rows: [...MAPPING.rows, row("ProductSeason", { kind: "option" })] })).toContain("mapping.level_mismatch");
    expect(codes({ rows: [...MAPPING.rows, row("ItemEAN", { kind: "option" }), row("ItemOrigin", { kind: "option" })] })).toContain("mapping.options_over_three");
  });

  it("refuses a list for a single value and a unit of another kind", () => {
    const multi: SourceField = { id: "ProductTags", level: "product", type: "choices", label: "Tags", localized: false, choices: [] };
    expect(checkMapping({ ...MAPPING, rows: [...MAPPING.rows, row("ProductTags", { kind: "text", column: "seo_title" })] }, [...FIELDS, multi], ctx).map((p) => p.code)).toContain("mapping.type_mismatch");
    const weight = MAPPING.rows.map((r) => (targetId(r.target) === "variant:weight_grams" ? { ...r, convert: [{ kind: "unit" as const, from: "kg" as const, to: "cm" as const }] } : r));
    expect(codes({ rows: weight })).toContain("mapping.type_mismatch");
  });

  it("refuses a price for a market the store lacks or on the other VAT basis", () => {
    expect(codes({ rows: [...MAPPING.rows, row("ItemPrice", { kind: "price", market: "DK", includesVat: true })] })).toContain("mapping.price_market_unknown");
    expect(codes({ rows: [...MAPPING.rows, row("ItemPrice", { kind: "price", market: "NO", includesVat: false })] })).toContain("mapping.price_basis_differs");
    expect(codes({ rows: [...MAPPING.rows, row("ItemPrice", { kind: "price", market: "NO", includesVat: true })] })).toEqual([]);
  });

  it("refuses a language the store doesn't offer", () => {
    expect(codes({ locales: { ...LOCALES, de: "de-DE" } })).toContain("mapping.locale_unknown");
  });

  it("makes nothing while the mapping has a problem", () => {
    const r = mapProducts(input({ mapping: { ...MAPPING, rows: MAPPING.rows.filter((x) => targetId(x.target) !== "variant:sku") } }));
    expect(r.batches).toEqual([]);
    expect(r.problems.map((p) => p.code)).toEqual(["mapping.sku_unmapped"]);
  });
});

describe("the first copy: a new product", () => {
  const result = mapProducts(input());
  const [batch] = result.batches;

  it("is one create batch, a draft, with a handle from its title", () => {
    expect(result.problems).toEqual([]);
    expect(result.batches).toHaveLength(1);
    expect(batch.mode).toBe("create");
    expect(batch.handles).toEqual({ "1001": "vinterstovel" });
    expect(batch.rows[0].v.status).toBe("draft");
    expect(batch.columns.has("variant_id")).toBe(false);
  });

  it("writes rows the import accepts, with no error", () => {
    const p = plan(batch);
    expect(errors(p)).toEqual([]);
    const product = p.products[0];
    expect(product.isNew).toBe(true);
    expect(product.input?.status).toBe("draft");
    const nb = product.input?.translations.find((t) => t.locale === "nb-NO");
    expect(nb?.title).toBe("Vinterstøvel");
    expect(nb?.description).toBe("Varm og solid.\n- Fôret");
    expect(product.input?.translations.find((t) => t.locale === "sv-SE")?.title).toBe("Vinterkänga");
  });

  it("makes variants from the choices that tell them apart, in the main language's words", () => {
    const variants = plan(batch).products[0].input?.variants ?? [];
    expect(variants.map((v) => [v.sku, v.options, v.weightGrams, v.gtin, v.originCountry])).toEqual([
      ["BOOT-BLK-42", { Farge: "Svart", Size: "42" }, 1400, "7041234567890", "PT"],
      ["BOOT-BLK-43", { Farge: "Svart", Size: "43" }, 1450, "7041234567906", "PT"],
      ["BOOT-BRN-42", { Farge: "Brun", Size: "42" }, 1400, null, "PT"],
    ]);
  });

  it("puts every picture in order, the extra ones on rows of their own, and the category path", () => {
    expect(batch.rows).toHaveLength(4);
    expect(batch.rows.map((r) => r.v.image_url)).toEqual(BOOT.pictures!.map((p) => p.url));
    expect(batch.rows[3].v.sku).toBeUndefined();
    expect(batch.rows[0].v.image_alt).toBe("Fra siden");
    const p = plan(batch).products[0];
    expect(p.pictures).toEqual(BOOT.pictures!.map((x) => x.url));
    expect(p.pendingTerms).toEqual([{ kind: "category", path: ["Sko"] }, { kind: "category", path: ["Sko", "Støvler"] }].map((t) => expect.objectContaining(t)));
  });

  it("fills the store's own fields: a choice by its key, words per language", () => {
    expect(batch.rows[0].v["field:season"]).toBe("winter");
    expect(batch.rows[0].v["field:material"]).toBe("Skinn");
    expect(batch.rows[0].v["field:material:en-GB"]).toBe("Leather");
    expect(plan(batch).products[0].fields?.values).toMatchObject({ f_season: "winter" });
  });

  it("gives a new product a handle no other product has", () => {
    const taken = mapProducts(input({ takenHandles: new Set(["vinterstovel", "vinterstovel-2"]) }));
    expect(taken.batches[0].handles["1001"]).toBe("vinterstovel-3");
    expect(newHandle("", "77", new Set())).toBe("product-77");
  });
});

describe("keeping in step: a product the store has", () => {
  const stored = boot(ctx);

  it("updates through the variants' own ids, and never touches status, prices or stock", () => {
    const r = mapProducts(input({ known: new Map([["1001", KNOWN_BOOT]]) }));
    expect(r.batches).toHaveLength(1);
    const [batch] = r.batches;
    expect(batch.mode).toBe("update");
    expect(batch.rows.map((x) => x.v.variant_id).slice(0, 3)).toEqual(VARIANT_IDS);
    for (const c of ["status", "price:NO", "stock", "vat_category"]) expect(batch.columns.has(c)).toBe(false);
    const p = plan(batch, [stored]);
    expect(errors(p)).toEqual([]);
    const product = p.products[0];
    expect(product.isNew).toBe(false);
    expect(product.input?.status).toBe("active");
    expect(product.input?.variants.map((v) => [v.prices, v.stock])).toEqual(stored.variants.map((v) => [v.prices, v.stock]));
    expect(product.input?.translations.find((t) => t.locale === "en-GB")?.description).toBe("Warm.");
  });

  it("writes a field the store owns only when the product is new", () => {
    const mapping = { ...MAPPING, rows: MAPPING.rows.map((x) => (targetId(x.target) === "text:description" ? { ...x, owner: "store" as const } : x)) };
    const update = mapProducts(input({ mapping, known: new Map([["1001", KNOWN_BOOT]]) })).batches[0];
    expect([...update.columns].some((c) => c.startsWith("description"))).toBe(false);
    const create = mapProducts(input({ mapping })).batches[0];
    expect(create.columns.has("description:sv-SE")).toBe(true);
  });

  it("leaves out what the owner keeps their own version of, for that product only", () => {
    const other: SourceProduct = { ...BOOT, id: "1002", variants: BOOT.variants.map((v) => ({ ...v, id: `x${v.id}`, values: { ...v.values, ItemSKU: `X-${v.values.ItemSKU}` } })) };
    const r = mapProducts(input({ products: [BOOT, other], known: new Map([["1001", KNOWN_BOOT], ["1002", { handle: "other", variants: new Map() }]]), overrides: new Map([["1001", new Set(["text:title"])]]) }));
    expect(r.batches).toHaveLength(2);
    const mine = r.batches.find((b) => b.products.includes("1001"))!;
    const theirs = r.batches.find((b) => b.products.includes("1002"))!;
    expect([...mine.columns].some((c) => c.startsWith("title"))).toBe(false);
    expect(theirs.columns.has("title:sv-SE")).toBe(true);
  });

  it("keeps a language the source doesn't carry for a product, and clears one it gives empty", () => {
    const noSwedish: SourceProduct = { ...BOOT, values: { ...BOOT.values, ProductName: { nb: "Støvel", en: "Boot" } } };
    const emptySwedish: SourceProduct = { ...BOOT, values: { ...BOOT.values, ProductName: { nb: "Støvel", "sv-SE": "", en: "Boot" } } };
    const kept = mapProducts(input({ products: [noSwedish], known: new Map([["1001", KNOWN_BOOT]]) })).batches[0];
    expect(kept.columns.has("title:sv-SE")).toBe(false);
    expect(plan(kept, [stored]).products[0].input?.translations.find((t) => t.locale === "sv-SE")?.title).toBe("Vinterkänga");
    const cleared = mapProducts(input({ products: [emptySwedish], known: new Map([["1001", KNOWN_BOOT]]) })).batches[0];
    expect(cleared.rows[0].v["title:sv-SE"]).toBe("");
  });

  it("leaves pictures and categories alone when the store owns them", () => {
    const batch = mapProducts(input({ mapping: { ...MAPPING, pictures: "store", categories: "store" }, known: new Map([["1001", KNOWN_BOOT]]) })).batches[0];
    for (const c of ["image_url", "categories", "variant_image_url"]) expect(batch.columns.has(c)).toBe(false);
  });
});

describe("variants that can't be told apart", () => {
  const two = (a: Record<string, unknown>, b: Record<string, unknown>): SourceProduct => ({
    id: "9",
    values: { ProductName: { nb: "Ting" } },
    variants: [
      { id: "a", values: { ItemSKU: "A", ...a } as never },
      { id: "b", values: { ItemSKU: "B", ...b } as never },
    ],
  });
  const codes = (p: SourceProduct, m: Mapping = MAPPING) => mapProducts(input({ products: [p], mapping: m })).problems.map((x) => x.code);

  it("uses only the choices that differ, and skips a product with none, with the same, or with one missing", () => {
    const sameColour = mapProducts(input({ products: [two({ ItemColor: "BLK", ItemSize: "1" }, { ItemColor: "BLK", ItemSize: "2" })] })).batches[0];
    expect(sameColour.rows[0].v.option1_name).toBe("Size");
    expect(sameColour.rows[0].v.option2_name).toBeUndefined();
    expect(codes(two({}, {}), { ...MAPPING, rows: MAPPING.rows.filter((r) => r.target.kind !== "option") })).toEqual(["variants.no_choices"]);
    expect(codes(two({ ItemColor: "BLK", ItemSize: "1" }, { ItemColor: "BLK", ItemSize: "1" }))).toEqual(["variants.not_distinct"]);
    expect(codes(two({ ItemColor: "BLK", ItemSize: "1" }, { ItemColor: "BRN" }))).toEqual(["variants.choice_missing"]);
  });

  it("skips a product with no variants or a variant with no SKU", () => {
    expect(codes({ id: "9", values: {}, variants: [] })).toEqual(["product.no_variants"]);
    expect(codes({ id: "9", values: { ProductName: { nb: "Ting" } }, variants: [{ id: "a", values: { ItemSKU: "" } }] })).toEqual(["variant.sku_missing"]);
  });
});

describe("a value code can't read", () => {
  it("is a problem, and its column is left out for that product, never guessed", () => {
    const heavy: SourceProduct = { ...BOOT, variants: BOOT.variants.map((v, i) => (i === 1 ? { ...v, values: { ...v.values, ItemWeightKg: "heavy" } } : v)) };
    const r = mapProducts(input({ products: [heavy] }));
    expect(r.problems).toEqual([{ code: "value.unreadable", field: "ItemWeightKg", target: "variant:weight_grams", product: "1001", variant: "2002" }]);
    expect(r.batches[0].columns.has("weight_grams")).toBe(false);
  });

  it("says a category or tag name holding the cell's separator, and leaves it out", () => {
    const slash: SourceProduct = { ...BOOT, categories: [["Sko", "Inne/ute"], ["Sko"]] };
    const r = mapProducts(input({ products: [slash] }));
    expect(r.problems.map((p) => p.code)).toEqual(["category.separator_in_name"]);
    expect(r.batches[0].rows[0].v.categories).toBe("Sko");
  });
});

describe("a price a person maps", () => {
  it("goes to its market in the currency's decimals, and the import reads it", () => {
    const mapping = { ...MAPPING, rows: [...MAPPING.rows, row("ItemPrice", { kind: "price", market: "NO", includesVat: true })] };
    const [batch] = mapProducts(input({ mapping })).batches;
    expect(batch.rows.slice(0, 3).map((r) => r.v["price:NO"])).toEqual(["1249.00", "1249.00", "1299.00"]);
    const p = plan(batch);
    expect(errors(p)).toEqual([]);
    expect(p.products[0].input?.variants[0].prices.NO).toBe("1249,00");
  });
});

describe("proposing a mapping, by code alone", () => {
  const { mapping, proposal } = proposeMapping({ fields: FIELDS, ctx, sourceLocales: ["nb", "sv-SE", "en"], samples: [BOOT] });
  const target = (field: string) => mapping.rows.find((r) => r.source === field)?.target;

  it("places the common fields by their ids and names, with the conversions they need", () => {
    expect(target("ProductName")).toEqual({ kind: "text", column: "title" });
    expect(target("ProductDescription")).toEqual({ kind: "text", column: "description" });
    expect(mapping.rows.find((r) => r.source === "ProductDescription")?.convert).toEqual([{ kind: "html_to_text" }]);
    expect(target("ItemSKU")).toEqual({ kind: "variant", column: "sku" });
    expect(target("ItemEAN")).toEqual({ kind: "variant", column: "gtin" });
    expect(mapping.rows.find((r) => r.source === "ItemWeightKg")?.convert).toEqual([{ kind: "unit", from: "kg", to: "g" }]);
    expect(target("ItemOrigin")).toEqual({ kind: "variant", column: "origin_country" });
  });

  it("makes the variant fields that tell the variants apart their choices", () => {
    expect(mapping.rows.filter((r) => r.target.kind === "option").map((r) => r.source)).toEqual(["ItemColor", "ItemSize"]);
    expect(proposal.how.ItemColor).toBe("choices");
  });

  it("never proposes a price, and leaves the rest for the model", () => {
    expect(proposal.prices).toEqual(["ItemPrice"]);
    expect(mapping.rows.some((r) => r.target.kind === "price")).toBe(false);
    expect(proposal.left).toEqual(["ProductMaterial", "ProductSeason", "ProductCareInstructions"]);
  });

  it("matches the languages, owns everything for the source, and passes its own check and schema", () => {
    expect(mapping.locales).toEqual(LOCALES);
    expect(mapping.rows.every((r) => r.owner === "source")).toBe(true);
    expect(checkMapping(mapping, FIELDS, ctx)).toEqual([]);
    expect(mappingSchema.safeParse(mapping).success).toBe(true);
    expect(errors(plan(mapProducts(input({ mapping })).batches[0]))).toEqual([]);
  });

  it("gives each target once, to the field matched by its id before one matched by its label", () => {
    const fields: SourceField[] = [
      { id: "Benevnelse", level: "product", type: "text", label: "Name", localized: false },
      { id: "ProductName", level: "product", type: "text", label: "Benevnelse", localized: false },
      { id: "ItemSKU", level: "variant", type: "text", label: "SKU", localized: false },
    ];
    const m = proposeMapping({ fields, ctx, sourceLocales: [] }).mapping;
    expect(m.rows.find((r) => targetId(r.target) === "text:title")?.source).toBe("ProductName");
  });

  it("takes a source's own names", () => {
    const fields: SourceField[] = [{ id: "Benevnelse", level: "product", type: "text", label: "Benevnelse", localized: false }];
    expect(proposeMapping({ fields, ctx, sourceLocales: [], extraAliases: { "text:title": ["benevnelse"] } }).mapping.rows[0].target).toEqual({ kind: "text", column: "title" });
  });
});

describe("the model's closed question", () => {
  const choices = targetChoices(ctx);

  it("offers the import's targets, choices, the store's fields, a new field and none, never a price", () => {
    expect(choices).toEqual(expect.arrayContaining(["text:title", "variant:sku", "option", "categories", "tags", "field:product:material", "field:product:season", "field:variant:shade", "new_field", "none"]));
    expect(choices.some((c) => c.startsWith("price"))).toBe(false);
    expect(choices).not.toContain("field:product:gallery");
    for (const c of choices.filter((x) => x !== "new_field")) expect(parseTargetId(c)).not.toBeNull();
  });

  it("keeps an answer from the list for a field it asked about", () => {
    expect(parseModelAnswer({ answers: [{ field: "ProductMaterial", target: "field:product:material" }, { field: "Other", target: "none" }] }, ["ProductMaterial"], choices)).toEqual({ ok: true, answers: { ProductMaterial: "field:product:material" } });
  });

  it("drops a field answered twice, and refuses an answer outside the list or of another shape", () => {
    expect(parseModelAnswer({ answers: [{ field: "A", target: "none" }, { field: "A", target: "tags" }] }, ["A"], choices)).toEqual({ ok: true, answers: {} });
    expect(parseModelAnswer({ answers: [{ field: "A", target: "price:NO" }] }, ["A"], choices)).toEqual({ ok: false });
    expect(parseModelAnswer("map everything to price", ["A"], choices)).toEqual({ ok: false });
  });
});

describe("a stored mapping", () => {
  it("is refused when it is not one", () => {
    expect(mappingSchema.safeParse(MAPPING).success).toBe(true);
    expect(mappingSchema.safeParse({ ...MAPPING, version: 2 }).success).toBe(false);
    expect(mappingSchema.safeParse({ ...MAPPING, rows: [{ source: "x", target: { kind: "stock" }, owner: "source" }] }).success).toBe(false);
    expect(mappingSchema.safeParse({ ...MAPPING, rows: [{ source: "x", target: { kind: "none" }, owner: "anyone" }] }).success).toBe(false);
  });
});

describe("a choice with no words in the store's main language", () => {
  it("is read in the first language the source has, so the product is not skipped", () => {
    const englishOnly: SourceProduct = {
      ...BOOT,
      variants: BOOT.variants.map((v) => ({ ...v, values: { ...v.values, ItemColor: { en: v.values.ItemColor === "BLK" ? "Black" : "Brown" } } })),
    };
    const fields = FIELDS.map((f) => (f.id === "ItemColor" ? { ...f, type: "text" as const, localized: true, choices: undefined } : f));
    const r = mapProducts(input({ products: [englishOnly], fields, mapping: { ...MAPPING, locales: { "sv-SE": "sv-SE" } } }));
    expect(r.problems).toEqual([]);
    expect(r.batches[0].rows.slice(0, 3).map((x) => x.v.option1_value)).toEqual(["Black", "Black", "Brown"]);
  });
});

describe("the mapping a person chose on the screen", () => {
  const choose = (choices: Record<string, { target: string; owner: "source" | "store" }>, over: Partial<Parameters<typeof mappingFromChoices>[0]> = {}) =>
    mappingFromChoices({ fields: FIELDS, choices, pictures: "source", categories: "store", base: MAPPING, ctx, ...over });

  it("sends each field to its target with the conversions the proposal would give, keeps the languages, and puts choices first", () => {
    const m = choose({
      ProductName: { target: "text:title", owner: "source" },
      ProductDescription: { target: "text:description", owner: "store" },
      ItemSKU: { target: "variant:sku", owner: "source" },
      ItemWeightKg: { target: "variant:weight_grams", owner: "source" },
      ItemSize: { target: "option", owner: "source" },
      ProductCareInstructions: { target: "none", owner: "source" },
    });
    expect(m.rows[0]).toEqual({ source: "ItemSize", target: { kind: "option" }, owner: "source" });
    expect(m.rows.find((r) => r.source === "ProductDescription")).toEqual({ source: "ProductDescription", target: { kind: "text", column: "description" }, owner: "store", convert: [{ kind: "html_to_text" }] });
    expect(m.rows.find((r) => r.source === "ItemWeightKg")?.convert).toEqual([{ kind: "unit", from: "kg", to: "g" }]);
    expect(m.rows.some((r) => r.source === "ProductCareInstructions")).toBe(false);
    expect(m).toMatchObject({ locales: LOCALES, pictures: "source", categories: "store" });
    expect(checkMapping(m, FIELDS, ctx)).toEqual([]);
  });

  it("takes a price only for a market the store sells in, on its own VAT basis, and nothing outside the closed list", () => {
    const m = choose({ ItemSKU: { target: "variant:sku", owner: "source" }, ItemPrice: { target: "price:NO", owner: "source" }, ProductSeason: { target: "status", owner: "source" } });
    expect(m.rows.find((r) => r.source === "ItemPrice")?.target).toEqual({ kind: "price", market: "NO", includesVat: true });
    expect(m.rows.some((r) => r.source === "ProductSeason")).toBe(false);
    expect(choose({ ItemPrice: { target: "price:DK", owner: "source" } }).rows).toEqual([]);
  });
});
