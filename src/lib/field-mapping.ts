/**
 * The mapping engine (D925 step 2, `docs/pim-inriver.md` 6 and 7), pure: an outside source's products (a PIM such as inRiver; later a
 * file of any layout, D451 §6) turned into the product import's neutral rows through a mapping the owner has seen.
 *
 * The source is described neutrally: fields with a data type, at the product or the variant level, a text either one string or one per
 * language, a choice a key from a list with words per language. A mapping row sends one source field (or several, joined) to one target
 * of the import (`productColumns()`: a text per language, an identifier, a variant choice, a custom field, categories, tags, a price),
 * through a closed set of conversions applied here, by code. The model never writes a value: it may only name a target for a field code
 * could not place (`targetChoices()`, `parseModelAnswer()`), and a price is never proposed (D925 decision 3).
 *
 * Who owns a field (section 7): a field the source owns is written at every sync; one the store owns only when the product is new. A
 * column present with a blank cell clears the product's value in the import, so a column the engine must not write for a product is left
 * out of that product's rows altogether: products are put in batches by the columns they leave out (`MappedBatch`), each a neutral file
 * of its own, `create` or `update`. A language a source value does not carry is left out the same way (a missing key keeps the store's
 * words; an empty one clears them). A value code cannot read is a problem, and its column is left out for that product, never guessed.
 *
 * Nothing here reads or writes the store: identities (`known`) and the store's context come in, rows and problems go out. The import's
 * own check then runs on the rows unchanged (D165).
 */
import { z } from "zod";

import { LIST_SEPARATOR } from "./field-csv";
import { isPlainField } from "./field-csv";
import { minorUnitDigits } from "./money";
import { CATEGORY_PATH_SEPARATOR, TEXT_COLUMNS, addressableFields, priceBasisOf, type NeutralRow, type ProductCsvContext } from "./product-csv";
import { htmlToText } from "./product-csv-shopify";
import { MAX_VARIANTS } from "./product-input";
import { slugify } from "./slug";
import type { FieldDef } from "./custom-fields";

// ---------------------------------------------------------------------------
// The source, described neutrally
// ---------------------------------------------------------------------------

export const SOURCE_FIELD_TYPES = ["text", "html", "number", "boolean", "date", "choice", "choices"] as const;
export type SourceFieldType = (typeof SOURCE_FIELD_TYPES)[number];
export type SourceLevel = "product" | "variant";

/** A choice of a source's list (an inRiver CVL value): a stable key and its words per language. */
export type SourceChoice = { key: string; words: Record<string, string> };

export type SourceField = {
  /** The source's own id of the field (inRiver's field type id, `ProductName`); never shown as the field's name when a label exists. */
  id: string;
  level: SourceLevel;
  type: SourceFieldType;
  /** The field's name for people, per language (or one). */
  label: string | Record<string, string>;
  /** Whether a text holds one value per language (an inRiver LocaleString). */
  localized: boolean;
  /** The list of a `choice` or `choices` field. */
  choices?: readonly SourceChoice[];
};

/** A value as the source gave it: a text per language is an object, `choices` an array of keys. `null` is no value. */
export type SourceValue = string | number | boolean | null | readonly string[] | Readonly<Record<string, string | null>>;

export type SourceVariant = { id: string; values: Readonly<Record<string, SourceValue>>; picture?: string | null };
export type SourcePicture = { url: string; alt?: string | Readonly<Record<string, string | null>> | null };
export type SourceProduct = {
  id: string;
  values: Readonly<Record<string, SourceValue>>;
  variants: readonly SourceVariant[];
  pictures?: readonly SourcePicture[];
  /** Category paths from the source's own tree (an inRiver channel's nodes), names in the store's main language. */
  categories?: readonly (readonly string[])[];
};

// ---------------------------------------------------------------------------
// Targets
// ---------------------------------------------------------------------------

/** The import's columns a source may fill, by level. Status, stock, VAT, kind, delivery and cost stay the store's: they are not here. */
export const PRODUCT_TEXT_TARGETS = TEXT_COLUMNS;
export const VARIANT_COLUMN_TARGETS = ["sku", "gtin", "weight_grams", "hs_code", "origin_country"] as const;
export type TextTarget = (typeof PRODUCT_TEXT_TARGETS)[number];
export type VariantColumnTarget = (typeof VARIANT_COLUMN_TARGETS)[number];

export type Target =
  | { kind: "text"; column: TextTarget }
  | { kind: "variant"; column: VariantColumnTarget }
  /** A variant choice (option); its position is the row's order among the option rows, its name the field's label unless given. */
  | { kind: "option"; name?: string }
  | { kind: "field"; entity: SourceLevel; name: string }
  | { kind: "categories" }
  | { kind: "tags" }
  /** A price, only ever mapped by a person: its market, and whether the source's amount includes VAT (never guessed). */
  | { kind: "price"; market: string; includesVat: boolean }
  | { kind: "none" };

export const UNITS = { g: { dim: "mass", per: 1 }, kg: { dim: "mass", per: 1000 }, lb: { dim: "mass", per: 453.592 }, oz: { dim: "mass", per: 28.3495 }, mm: { dim: "length", per: 1 }, cm: { dim: "length", per: 10 }, m: { dim: "length", per: 1000 }, in: { dim: "length", per: 25.4 } } as const;
export type Unit = keyof typeof UNITS;

/** The closed set of conversions, applied in order by code. */
export type Conversion =
  | { kind: "html_to_text" }
  | { kind: "number" }
  | { kind: "unit"; from: Unit; to: Unit }
  | { kind: "value_map"; map: Readonly<Record<string, string>> }
  | { kind: "boolean" }
  | { kind: "split"; separator: string };

export type Owner = "source" | "store";

export type MappingRow = {
  /** One source field, or several joined by `separator` (a single space when none). */
  source: string | readonly string[];
  separator?: string;
  target: Target;
  convert?: readonly Conversion[];
  owner: Owner;
  /** Set when the model placed the field (the closed question), so the screen can say so; a person's choice leaves it out. */
  placedBy?: "model";
};

export type Mapping = {
  version: 1;
  rows: readonly MappingRow[];
  /** The source's languages to the store's (`sv-SE` → `sv`); a source language not here is not read. */
  locales: Readonly<Record<string, string>>;
  /** The source's pictures and category tree: who owns them, or `off` (not read). */
  pictures: Owner | "off";
  categories: Owner | "off";
};

const unitSchema = z.enum(Object.keys(UNITS) as [Unit, ...Unit[]]);
const ownerSchema = z.enum(["source", "store"]);
const targetSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("text"), column: z.enum(PRODUCT_TEXT_TARGETS) }),
  z.object({ kind: z.literal("variant"), column: z.enum(VARIANT_COLUMN_TARGETS) }),
  z.object({ kind: z.literal("option"), name: z.string().trim().min(1).max(60).optional() }),
  z.object({ kind: z.literal("field"), entity: z.enum(["product", "variant"]), name: z.string().min(1).max(100) }),
  z.object({ kind: z.literal("categories") }),
  z.object({ kind: z.literal("tags") }),
  z.object({ kind: z.literal("price"), market: z.string().regex(/^[A-Z]{2}$/), includesVat: z.boolean() }),
  z.object({ kind: z.literal("none") }),
]);
const conversionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("html_to_text") }),
  z.object({ kind: z.literal("number") }),
  z.object({ kind: z.literal("unit"), from: unitSchema, to: unitSchema }),
  z.object({ kind: z.literal("value_map"), map: z.record(z.string().max(200), z.string().max(500)) }),
  z.object({ kind: z.literal("boolean") }),
  z.object({ kind: z.literal("split"), separator: z.string().min(1).max(5) }),
]);

/** A stored mapping, as `pim_connections.mapping` keeps it; anything else is refused before it is used. */
export const mappingSchema = z.object({
  version: z.literal(1),
  rows: z
    .array(
      z.object({
        source: z.union([z.string().min(1).max(200), z.array(z.string().min(1).max(200)).min(1).max(10)]),
        separator: z.string().max(10).optional(),
        target: targetSchema,
        convert: z.array(conversionSchema).max(6).optional(),
        owner: ownerSchema,
        placedBy: z.literal("model").optional(),
      }),
    )
    .max(500),
  locales: z.record(z.string().min(2).max(20), z.string().min(2).max(20)),
  pictures: z.enum(["source", "store", "off"]),
  categories: z.enum(["source", "store", "off"]),
}) satisfies z.ZodType<Mapping>;

const sourcesOf = (row: MappingRow): readonly string[] => (typeof row.source === "string" ? [row.source] : row.source);

/** The level a target lives at: a variant's columns, its choices and its own fields are the variant's; the rest are the product's. */
export function targetLevel(target: Target): SourceLevel | null {
  switch (target.kind) {
    case "variant":
    case "option":
    case "price":
      return "variant";
    case "field":
      return target.entity;
    case "none":
      return null;
    default:
      return "product";
  }
}

/** A target as one stable id, for a dropdown, the model's closed list and duplicates: `text:title`, `field:variant:Size`, `option`. */
export function targetId(target: Target): string {
  switch (target.kind) {
    case "text":
    case "variant":
      return `${target.kind}:${target.column}`;
    case "field":
      return `field:${target.entity}:${target.name}`;
    case "price":
      return `price:${target.market}`;
    default:
      return target.kind;
  }
}

// ---------------------------------------------------------------------------
// Problems
// ---------------------------------------------------------------------------

export const MAPPING_PROBLEMS = [
  // The mapping itself: each stops the sync until a person changes the mapping.
  "mapping.field_unknown",
  "mapping.target_unknown",
  "mapping.target_twice",
  "mapping.level_mismatch",
  "mapping.type_mismatch",
  "mapping.options_over_three",
  "mapping.sku_unmapped",
  "mapping.price_market_unknown",
  "mapping.price_basis_differs",
  "mapping.locale_unknown",
  // One product: it is skipped (or its column left out) and said.
  "product.no_variants",
  "product.too_many_variants",
  "variants.no_choices",
  "variants.choice_missing",
  "variants.not_distinct",
  "variant.sku_missing",
  "value.unreadable",
  "category.separator_in_name",
  "tag.separator_in_name",
] as const;
export type MappingProblemCode = (typeof MAPPING_PROBLEMS)[number];

/** A problem names ids only (a source field, a product, a target), never a value: words are the screen's, from the code. */
export type MappingProblem = { code: MappingProblemCode; field?: string; target?: string; product?: string; variant?: string };

// ---------------------------------------------------------------------------
// Checking a mapping against the source and the store
// ---------------------------------------------------------------------------

const TEXTUAL: readonly SourceFieldType[] = ["text", "html", "choice", "number", "date", "boolean"];
const LISTY: readonly SourceFieldType[] = ["text", "choice", "choices"];

/** The store's field a `field` target names, if it is one a file can address. */
function fieldDef(ctx: ProductCsvContext, target: Extract<Target, { kind: "field" }>): FieldDef | null {
  return addressableFields(ctx, target.entity).find((d) => d.name === target.name) ?? null;
}

/** Whether a source field of this type can fill this target. */
function typeFits(type: SourceFieldType, target: Target, def: FieldDef | null, convert: readonly Conversion[]): boolean {
  const splits = convert.some((c) => c.kind === "split");
  switch (target.kind) {
    case "categories":
    case "tags":
      return LISTY.includes(type);
    case "option":
      return type === "choice" || type === "text" || type === "number" || type === "boolean";
    case "price":
      return type === "number" || type === "text";
    case "field":
      if (!def || !isPlainField(def) || def.type === "money") return false;
      if (def.type === "checkbox") return type === "choices" || type === "choice" || (type === "text" && splits);
      if (def.type === "boolean") return type === "boolean" || type === "text" || type === "choice";
      if (def.type === "number" || def.type === "measurement") return type === "number" || type === "text";
      return TEXTUAL.includes(type);
    case "none":
      return true;
    default:
      return type !== "choices";
  }
}

/**
 * What is wrong with a mapping before any product is read: unknown fields and targets, a target filled twice, a level or a type that
 * cannot fit, more than three choices, no SKU, a price for a market the store lacks or on another VAT basis, an unknown language.
 */
export function checkMapping(mapping: Mapping, fields: readonly SourceField[], ctx: ProductCsvContext): MappingProblem[] {
  const out: MappingProblem[] = [];
  const byId = new Map(fields.map((f) => [f.id, f]));
  const seen = new Set<string>();
  let options = 0;
  let sku = false;
  for (const row of mapping.rows) {
    const id = targetId(row.target);
    const srcs = sourcesOf(row);
    const unknown = srcs.find((s) => !byId.has(s));
    if (unknown) {
      out.push({ code: "mapping.field_unknown", field: unknown, target: id });
      continue;
    }
    if (row.target.kind === "none") continue;
    if (row.target.kind === "option") options += 1;
    else if (seen.has(id)) out.push({ code: "mapping.target_twice", field: srcs[0], target: id });
    seen.add(id);
    if (row.target.kind === "variant" && row.target.column === "sku") sku = true;
    const def = row.target.kind === "field" ? fieldDef(ctx, row.target) : null;
    if (row.target.kind === "field" && !def) {
      out.push({ code: "mapping.target_unknown", field: srcs[0], target: id });
      continue;
    }
    const level = targetLevel(row.target);
    // A product's value may fill each of its variants; a variant's value cannot be one product's.
    if (level === "product" && srcs.some((s) => byId.get(s)?.level === "variant")) out.push({ code: "mapping.level_mismatch", field: srcs[0], target: id });
    for (const s of srcs) {
      const f = byId.get(s)!;
      if (!typeFits(f.type, row.target, def, row.convert ?? [])) out.push({ code: "mapping.type_mismatch", field: s, target: id });
    }
    if (row.target.kind === "option" && srcs.some((s) => byId.get(s)?.level !== "variant")) out.push({ code: "mapping.level_mismatch", field: srcs[0], target: id });
    if (row.target.kind === "price") {
      const market = ctx.markets.find((m) => m.code === (row.target as { market: string }).market);
      if (!market) out.push({ code: "mapping.price_market_unknown", field: srcs[0], target: id });
      if (row.target.includesVat !== (priceBasisOf(ctx.audience) === "incl_vat")) out.push({ code: "mapping.price_basis_differs", field: srcs[0], target: id });
    }
    for (const c of row.convert ?? []) {
      if (c.kind === "unit" && UNITS[c.from].dim !== UNITS[c.to].dim) out.push({ code: "mapping.type_mismatch", field: srcs[0], target: id });
    }
  }
  if (options > 3) out.push({ code: "mapping.options_over_three" });
  if (!sku) out.push({ code: "mapping.sku_unmapped", target: "variant:sku" });
  for (const [from, to] of Object.entries(mapping.locales)) if (!ctx.locales.includes(to)) out.push({ code: "mapping.locale_unknown", target: `${from}:${to}` });
  return out;
}

// ---------------------------------------------------------------------------
// Languages
// ---------------------------------------------------------------------------

const lang = (locale: string) => locale.toLowerCase().split(/[-_]/)[0];

/**
 * The source's languages matched to the store's: the same tag first, then the same language (`sv-SE` and `sv`) where only one of the
 * store's has it. A source language with no match, or two, is left out (a person may add it).
 */
export function matchLocales(sourceLocales: readonly string[], storeLocales: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  const taken = new Set<string>();
  for (const s of sourceLocales) {
    const exact = storeLocales.find((l) => l.toLowerCase() === s.toLowerCase().replace("_", "-"));
    if (exact && !taken.has(exact)) {
      out[s] = exact;
      taken.add(exact);
    }
  }
  for (const s of sourceLocales) {
    if (out[s]) continue;
    const same = storeLocales.filter((l) => lang(l) === lang(s) && !taken.has(l));
    const rivals = sourceLocales.filter((o) => !out[o] && lang(o) === lang(s));
    if (same.length === 1 && rivals.length === 1) {
      out[s] = same[0];
      taken.add(same[0]);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Values
// ---------------------------------------------------------------------------

type Read = { ok: true; text: string } | { ok: false } | { absent: true };
const ABSENT: Read = { absent: true };
const FAIL: Read = { ok: false };
const okText = (text: string): Read => ({ ok: true, text });

const isRecord = (v: SourceValue): v is Readonly<Record<string, string | null>> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * A number from a source's text. Spaces are thousands; with both a comma and a point the last is the decimal mark ("1.234,5",
 * "1,234.5"); one mark alone is always the decimal mark ("1,234" is one and a quarter kilo, as a PIM's weight would be), and the same
 * mark twice is thousands ("1.234.567"). Null when it is not a number.
 */
export function readNumber(text: string): number | null {
  const t = text.replace(/[\s  ]/g, "");
  if (!/^-?[\d.,]*\d[\d.,]*$/.test(t)) return null;
  const commas = (t.match(/,/g) ?? []).length;
  const points = (t.match(/\./g) ?? []).length;
  let plain: string;
  if (commas > 0 && points > 0) {
    const decimal = t.lastIndexOf(",") > t.lastIndexOf(".") ? "," : ".";
    const thousands = decimal === "," ? "." : ",";
    if ((t.match(new RegExp(`\\${decimal}`, "g")) ?? []).length > 1) return null;
    plain = t.split(thousands).join("").replace(decimal, ".");
  } else if (commas + points === 0) plain = t;
  else if (commas + points === 1) plain = t.replace(",", ".");
  else if (/^-?\d{1,3}([.,]\d{3})+$/.test(t)) plain = t.replace(/[.,]/g, "");
  else return null;
  if (!/^-?\d*\.?\d+$/.test(plain)) return null;
  const n = Number(plain);
  return Number.isFinite(n) ? n : null;
}

const TRUE_WORDS = ["true", "yes", "1", "ja", "j", "y", "oui", "si", "sí", "tak", "x"];
const FALSE_WORDS = ["false", "no", "0", "nei", "nej", "nein", "n", "non", "nie", ""];

/** A choice's words in a language, its key where it has none. */
function choiceWords(field: SourceField, key: string, locale: string, mapping: Mapping): string {
  const choice = field.choices?.find((c) => c.key === key);
  if (!choice) return key;
  const sourceLocale = Object.entries(mapping.locales).find(([, to]) => to === locale)?.[0];
  return (sourceLocale ? choice.words[sourceLocale] : undefined) ?? choice.words[locale] ?? key;
}

/** One source field's value in one store language, before conversions. */
function rawText(field: SourceField, value: SourceValue | undefined, locale: string, mapping: Mapping, keepKeys: boolean): Read {
  if (value === undefined) return ABSENT;
  if (value === null) return okText("");
  if (isRecord(value)) {
    const sourceLocale = Object.entries(mapping.locales).find(([, to]) => to === locale)?.[0];
    if (!sourceLocale || !Object.hasOwn(value, sourceLocale)) return ABSENT;
    return okText(value[sourceLocale] ?? "");
  }
  if (Array.isArray(value)) return okText(value.map((k) => (keepKeys ? k : choiceWords(field, k, locale, mapping))).join(LIST_SEPARATOR));
  if (typeof value === "boolean") return okText(value ? "true" : "false");
  if (typeof value === "number") return Number.isFinite(value) ? okText(String(value)) : FAIL;
  if (field.type === "choice") return okText(keepKeys ? (value as string) : choiceWords(field, value as string, locale, mapping));
  return okText(value as string);
}

function convert(text: string, conversions: readonly Conversion[]): Read {
  let t = text;
  for (const c of conversions) {
    if (t.trim() === "") return okText("");
    switch (c.kind) {
      case "html_to_text":
        t = htmlToText(t);
        break;
      case "number": {
        const n = readNumber(t);
        if (n === null) return FAIL;
        t = String(n);
        break;
      }
      case "unit": {
        const n = readNumber(t);
        if (n === null) return FAIL;
        const value = (n * UNITS[c.from].per) / UNITS[c.to].per;
        t = String(Math.round(value * 1e6) / 1e6);
        break;
      }
      case "value_map":
        t = t
          .split(LIST_SEPARATOR)
          .map((part) => c.map[part] ?? part)
          .join(LIST_SEPARATOR);
        break;
      case "boolean": {
        const w = t.trim().toLowerCase();
        if (TRUE_WORDS.includes(w)) t = "true";
        else if (FALSE_WORDS.includes(w)) t = "false";
        else return FAIL;
        break;
      }
      case "split":
        t = t
          .split(c.separator)
          .map((p) => p.trim())
          .filter((p) => p !== "")
          .join(LIST_SEPARATOR);
        break;
    }
  }
  return okText(t.trim());
}

/** A row's text for one owner (the product or a variant) in one language: its sources joined, converted. */
function rowText(row: MappingRow, fields: ReadonlyMap<string, SourceField>, values: Readonly<Record<string, SourceValue>>, locale: string, mapping: Mapping, keepKeys: boolean): Read {
  const parts: string[] = [];
  let absent = 0;
  for (const s of sourcesOf(row)) {
    const r = rawText(fields.get(s)!, values[s], locale, mapping, keepKeys);
    if ("absent" in r) {
      absent += 1;
      continue;
    }
    if (!r.ok) return FAIL;
    if (r.text.trim() !== "") parts.push(r.text.trim());
  }
  if (absent === sourcesOf(row).length) return ABSENT;
  return convert(parts.join(row.separator ?? " "), row.convert ?? []);
}

/** A cell for the target from the converted text, in the import's own form, or a failure the import would refuse anyway. */
function cellFor(target: Target, text: string, ctx: ProductCsvContext, def: FieldDef | null, unitTo: Unit | null): Read {
  if (text === "") return okText("");
  switch (target.kind) {
    case "variant":
      if (target.column === "weight_grams") {
        const n = readNumber(text);
        return n === null || n <= 0 ? FAIL : okText(String(Math.round(n)));
      }
      if (target.column === "gtin") return okText(text.replace(/[\s-]/g, ""));
      return okText(text);
    case "price": {
      const market = ctx.markets.find((m) => m.code === target.market);
      const n = readNumber(text);
      if (!market || n === null || n < 0) return FAIL;
      return okText(n.toFixed(minorUnitDigits(market.currency)));
    }
    case "field":
      if (!def) return FAIL;
      if (def.type === "number") return readNumber(text) === null ? FAIL : okText(String(readNumber(text)));
      if (def.type === "measurement") {
        const n = readNumber(text);
        const unit = unitTo ?? def.units?.[0] ?? null;
        return n === null || unit === null ? FAIL : okText(`${n} ${unit}`);
      }
      return okText(text);
    default:
      return okText(text);
  }
}

// ---------------------------------------------------------------------------
// Products to rows
// ---------------------------------------------------------------------------

/** What the store already has from the source (`pim_links`): a product's handle and its variants' ids by the source's ids. */
export type Known = { handle: string; variants: ReadonlyMap<string, string> };

export type MapInput = {
  mapping: Mapping;
  fields: readonly SourceField[];
  products: readonly SourceProduct[];
  ctx: ProductCsvContext;
  /** Products the store already has from this source, by the source's product id. */
  known: ReadonlyMap<string, Known>;
  /** Every handle the store uses, so a new product's never collides. */
  takenHandles: ReadonlySet<string>;
  /** Per product, the targets (`targetId()`) the owner keeps their own version of (section 7, *Keep my version*). */
  overrides?: ReadonlyMap<string, ReadonlySet<string>>;
};

/** One neutral file's worth: products that write the same columns, created or updated. */
export type MappedBatch = {
  mode: "create" | "update";
  columns: Set<string>;
  rows: NeutralRow[];
  /** The source's product ids in this batch, in order. */
  products: string[];
  /** New products' handles by the source's id, for `pim_links` once the import has made them. */
  handles: Record<string, string>;
};

export type MapResult = { batches: MappedBatch[]; problems: MappingProblem[] };

/** A handle for a new product from its title, made unique against the store's and the run's. */
export function newHandle(title: string, sourceId: string, taken: Set<string>): string {
  const base = slugify(title) || slugify(`product-${sourceId}`) || "product";
  let handle = base;
  for (let i = 2; taken.has(handle); i += 1) handle = `${base.slice(0, 75)}-${i}`;
  taken.add(handle);
  return handle;
}

type Cells = Record<string, string>;
type Built = { product: Cells; variants: Cells[]; pictures: { url: string; alt: string }[]; omit: Set<string>; columns: Set<string>; problems: MappingProblem[] };

/** The column names a target writes in a store language (`title`, `title:sv`, `field:Care:sv`); the primary language's carries none. */
function columnOf(target: Target, locale: string | null, ctx: ProductCsvContext): string | null {
  const suffix = locale === null || locale === ctx.primaryLocale ? "" : `:${locale}`;
  switch (target.kind) {
    case "text":
      return `${target.column}${suffix}`;
    case "variant":
      return locale === null ? target.column : null;
    case "field":
      return `${target.entity === "product" ? "field" : "variant_field"}:${target.name}${suffix}`;
    case "categories":
    case "tags":
      return locale === null ? target.kind : null;
    case "price":
      return locale === null ? `price:${target.market}` : null;
    default:
      return null;
  }
}

/** Whether a target holds words per language. */
function perLanguage(target: Target, def: FieldDef | null): boolean {
  if (target.kind === "text") return true;
  return target.kind === "field" && !!def && (def.type === "text" || def.type === "textarea");
}

/**
 * The languages a row is written in: for words per language, each store language the mapping reads (or the main one for a source with one
 * value); for anything else one cell (`column: null`), read in the main language.
 */
function localesFor(row: MappingRow, def: FieldDef | null, fields: ReadonlyMap<string, SourceField>, mapping: Mapping, ctx: ProductCsvContext): { read: string; column: string | null }[] {
  const localized = sourcesOf(row).some((s) => fields.get(s)?.localized || fields.get(s)?.type === "choice" || fields.get(s)?.type === "choices");
  if (!perLanguage(row.target, def) || !localized) return [{ read: ctx.primaryLocale, column: perLanguage(row.target, def) ? ctx.primaryLocale : null }];
  return ctx.locales.filter((l) => Object.values(mapping.locales).includes(l)).map((l) => ({ read: l, column: l }));
}

/** Whether a choice goes in as its key: a store field of choices keeps keys, and a code (a country, a tariff number) is a key, not words. */
const keepsKeys = (target: Target, def: FieldDef | null): boolean =>
  target.kind === "variant" || (target.kind === "field" && !!def && ["select", "radio", "buttons", "checkbox"].includes(def.type));

function buildProduct(p: SourceProduct, input: MapInput, fields: ReadonlyMap<string, SourceField>, isNew: boolean): Built {
  const { mapping, ctx } = input;
  const out: Built = { product: {}, variants: p.variants.map(() => ({})), pictures: [], omit: new Set(), columns: new Set(), problems: [] };
  const overrides = input.overrides?.get(p.id) ?? new Set<string>();
  // The SKU is how the import finds a variant: always written, whoever owns it.
  const writes = (row: MappingRow) => isNew || targetId(row.target) === "variant:sku" || (row.owner === "source" && !overrides.has(targetId(row.target)));

  for (const row of mapping.rows) {
    const { target } = row;
    if (target.kind === "none" || target.kind === "option") continue;
    const def = target.kind === "field" ? fieldDef(ctx, target) : null;
    const keepKeys = keepsKeys(target, def);
    const unitTo = (row.convert ?? []).reduce<Unit | null>((u, c) => (c.kind === "unit" ? c.to : u), null);
    for (const { read: locale, column: columnLocale } of localesFor(row, def, fields, mapping, ctx)) {
      const column = columnOf(target, columnLocale, ctx);
      if (!column) continue;
      out.columns.add(column);
      if (!writes(row)) {
        out.omit.add(column);
        continue;
      }
      const level = targetLevel(target);
      const owners: { cells: Cells; values: Readonly<Record<string, SourceValue>>; variant?: string }[] =
        level === "product" ? [{ cells: out.product, values: p.values }] : p.variants.map((v, i) => ({ cells: out.variants[i], values: { ...p.values, ...v.values }, variant: v.id }));
      for (const o of owners) {
        const read = rowText(row, fields, o.values, locale, mapping, keepKeys);
        if ("absent" in read) {
          out.omit.add(column);
          continue;
        }
        const cell = read.ok ? cellFor(target, read.text, ctx, def, unitTo) : FAIL;
        if (!("ok" in cell) || !cell.ok) {
          out.problems.push({ code: "value.unreadable", field: sourcesOf(row)[0], target: targetId(target), product: p.id, variant: o.variant });
          out.omit.add(column);
          continue;
        }
        let text = cell.text;
        if (target.kind === "tags" && text.split(LIST_SEPARATOR).some((t) => t.includes("|"))) {
          out.problems.push({ code: "tag.separator_in_name", product: p.id, field: sourcesOf(row)[0] });
          text = text.split(LIST_SEPARATOR).filter((t) => !t.includes("|")).join(LIST_SEPARATOR);
        }
        if (target.kind === "categories") text = text.split(LIST_SEPARATOR).filter((part) => safePath(out, p.id, [part])).join(LIST_SEPARATOR);
        o.cells[column] = text;
      }
    }
  }

  // The source's own category tree and pictures.
  if (mapping.categories !== "off" && p.categories) {
    out.columns.add("categories");
    if (isNew || (mapping.categories === "source" && !overrides.has("categories"))) {
      const paths = p.categories.filter((path) => path.length > 0 && safePath(out, p.id, path));
      const fromRows = out.product.categories ? out.product.categories.split(LIST_SEPARATOR) : [];
      out.product.categories = [...fromRows, ...paths.map((path) => path.map((n) => n.trim()).join(CATEGORY_PATH_SEPARATOR))].filter((x, i, all) => x !== "" && all.indexOf(x) === i).join(LIST_SEPARATOR);
    } else out.omit.add("categories");
  }
  if (mapping.pictures !== "off" && p.pictures) {
    for (const c of ["image_url", "image_position", "image_alt"]) out.columns.add(c);
    if (isNew || (mapping.pictures === "source" && !overrides.has("pictures"))) {
      const sourceLocale = Object.entries(mapping.locales).find(([, to]) => to === ctx.primaryLocale)?.[0];
      out.pictures = p.pictures.map((pic) => ({
        url: pic.url,
        alt: typeof pic.alt === "string" ? pic.alt : pic.alt && sourceLocale ? (pic.alt[sourceLocale] ?? "") : "",
      }));
    } else for (const c of ["image_url", "image_position", "image_alt"]) out.omit.add(c);
  }
  if (mapping.pictures !== "off" && p.variants.some((v) => v.picture !== undefined)) {
    out.columns.add("variant_image_url");
    if (isNew || (mapping.pictures === "source" && !overrides.has("pictures"))) p.variants.forEach((v, i) => (out.variants[i].variant_image_url = v.picture ?? ""));
    else out.omit.add("variant_image_url");
  }
  return out;
}

/** Whether a category path's names can be written without the separators of the cell; a path that cannot is said and left out. */
function safePath(out: Built, product: string, path: readonly string[]): boolean {
  const names = path.length === 1 ? path[0].split(CATEGORY_PATH_SEPARATOR.trim()).map((n) => n.trim()) : path;
  if (path.length > 1 && names.some((n) => n.includes("/") || n.includes("|"))) {
    out.problems.push({ code: "category.separator_in_name", product });
    return false;
  }
  if (path.length === 1 && path[0].includes("|")) {
    out.problems.push({ code: "category.separator_in_name", product });
    return false;
  }
  return true;
}

/** The variant choices of a product: names and each variant's values, from the option rows in order. Null with a problem when it can't. */
function choicesOf(p: SourceProduct, input: MapInput, fields: ReadonlyMap<string, SourceField>): { names: string[]; values: string[][] } | MappingProblem {
  const rows = input.mapping.rows.filter((r) => r.target.kind === "option");
  const { ctx, mapping } = input;
  if (p.variants.length <= 1) return { names: [], values: p.variants.map(() => []) };
  // Only the choices that tell this product's variants apart: a size that is the same on every variant is not a choice of it.
  // A choice in the store's main language; where the source has no words in it, in the first language it has (a choice in other words
  // still tells the variants apart, and the owner can rename it), so a product is not skipped for a missing translation.
  const readChoice = (row: MappingRow, values: Readonly<Record<string, SourceValue>>): Read => {
    const main = rowText(row, fields, values, ctx.primaryLocale, mapping, false);
    if (!("absent" in main) && !(main.ok && main.text === "")) return main;
    for (const s of sourcesOf(row)) {
      const v = values[s];
      const field = fields.get(s)!;
      if (isRecord(v)) {
        const first = Object.values(v).find((x): x is string => typeof x === "string" && x.trim() !== "");
        if (first) return convert(first, row.convert ?? []);
      } else if (field.type === "choice" && typeof v === "string") {
        const words = Object.values(field.choices?.find((c) => c.key === v)?.words ?? {}).find((x) => x.trim() !== "");
        return convert(words ?? v, row.convert ?? []);
      }
    }
    return main;
  };
  const read = rows.map((row) => p.variants.map((v) => readChoice(row, { ...p.values, ...v.values })));
  const used = rows.map((_, i) => i).filter((i) => new Set(read[i].map((r) => ("ok" in r && r.ok ? r.text : ""))).size > 1);
  if (used.length === 0) return { code: rows.length === 0 ? "variants.no_choices" : "variants.not_distinct", product: p.id };
  const names = used.map((i) => {
    const row = rows[i];
    const t = row.target as Extract<Target, { kind: "option" }>;
    if (t.name) return t.name;
    const label = fields.get(sourcesOf(row)[0])!.label;
    return typeof label === "string" ? label : (label[Object.entries(mapping.locales).find(([, to]) => to === ctx.primaryLocale)?.[0] ?? ""] ?? Object.values(label)[0] ?? sourcesOf(row)[0]);
  });
  const values: string[][] = p.variants.map(() => []);
  for (const i of used) {
    for (let v = 0; v < p.variants.length; v += 1) {
      const r = read[i][v];
      if (!("ok" in r) || !r.ok || r.text === "") return { code: "variants.choice_missing", product: p.id, variant: p.variants[v].id, field: sourcesOf(rows[i])[0] };
      values[v].push(r.text);
    }
  }
  const tuples = new Set(values.map((v) => JSON.stringify(v)));
  if (tuples.size !== values.length) return { code: "variants.not_distinct", product: p.id };
  return { names, values };
}

/**
 * The source's products as the import's neutral rows, in batches by mode and by the columns they leave out. The mapping must have passed
 * `checkMapping()`: with a mapping problem nothing is made and the problems are answered.
 */
export function mapProducts(input: MapInput): MapResult {
  const fields = new Map(input.fields.map((f) => [f.id, f]));
  const mappingProblems = checkMapping(input.mapping, input.fields, input.ctx);
  if (mappingProblems.length > 0) return { batches: [], problems: mappingProblems };

  const problems: MappingProblem[] = [];
  const taken = new Set(input.takenHandles);
  for (const k of input.known.values()) taken.add(k.handle);
  const batches = new Map<string, MappedBatch>();
  const optionCount = Math.min(3, input.mapping.rows.filter((r) => r.target.kind === "option").length);

  for (const p of input.products) {
    const known = input.known.get(p.id) ?? null;
    const isNew = known === null;
    if (p.variants.length === 0) {
      problems.push({ code: "product.no_variants", product: p.id });
      continue;
    }
    if (p.variants.length > MAX_VARIANTS) {
      problems.push({ code: "product.too_many_variants", product: p.id });
      continue;
    }
    const choices = choicesOf(p, input, fields);
    if ("code" in choices) {
      problems.push(choices);
      continue;
    }
    const built = buildProduct(p, input, fields, isNew);
    problems.push(...built.problems);
    const missingSku = p.variants.findIndex((_, i) => (built.variants[i].sku ?? "").trim() === "" && !(known?.variants.has(p.variants[i].id)));
    if (missingSku !== -1) {
      problems.push({ code: "variant.sku_missing", product: p.id, variant: p.variants[missingSku].id });
      continue;
    }

    const handle = known?.handle ?? newHandle(built.product.title ?? "", p.id, taken);
    const columns = new Set<string>(["handle", ...built.columns]);
    for (let i = 1; i <= optionCount; i += 1) columns.add(`option${i}_name`).add(`option${i}_value`);
    if (isNew) columns.add("status");
    else columns.add("variant_id");
    for (const c of built.omit) columns.delete(c);

    const key = `${isNew ? "create" : "update"}|${[...columns].sort().join(",")}`;
    let batch = batches.get(key);
    if (!batch) {
      batch = { mode: isNew ? "create" : "update", columns, rows: [], products: [], handles: {} };
      batches.set(key, batch);
    }
    batch.products.push(p.id);
    if (isNew) batch.handles[p.id] = handle;

    const pick = (cells: Cells): Cells => Object.fromEntries(Object.entries(cells).filter(([c]) => columns.has(c)));
    const count = Math.max(p.variants.length, built.pictures.length);
    for (let i = 0; i < count; i += 1) {
      const v: Cells = { handle };
      if (i === 0) {
        Object.assign(v, pick(built.product));
        if (isNew) v.status = "draft";
        choices.names.forEach((name, n) => (v[`option${n + 1}_name`] = name));
      }
      if (i < p.variants.length) {
        Object.assign(v, pick(built.variants[i]));
        choices.values[i].forEach((value, n) => (v[`option${n + 1}_value`] = value));
        const id = known?.variants.get(p.variants[i].id);
        if (id) v.variant_id = id;
      }
      const pic = built.pictures[i];
      if (pic && columns.has("image_url")) {
        v.image_url = pic.url;
        v.image_position = String(i + 1);
        v.image_alt = pic.alt;
      }
      batch.rows.push({ row: batch.rows.length + 2, v });
    }
  }
  return { batches: [...batches.values()], problems };
}

// ---------------------------------------------------------------------------
// Proposing a mapping: code first, the model only for what is left
// ---------------------------------------------------------------------------

const normal = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/g, "");

/**
 * Names of fields per target, in the languages Kaizena Flow sells in (D451 `COLUMN_ALIASES`), compared without case, accents, spaces or
 * punctuation. A source may add its own (`extraAliases`); an id prefixed by its entity (`ProductName`, `ItemEAN`) is also read without it.
 */
export const COLUMN_ALIASES: Readonly<Record<string, readonly string[]>> = {
  "text:title": ["name", "title", "productname", "producttitle", "navn", "namn", "produktnavn", "produktnamn", "tittel", "titel", "bezeichnung", "produktname", "nom", "nomduproduit", "nombre", "nome", "naam", "nazwa"],
  "text:description": ["description", "longdescription", "beskrivelse", "beskrivning", "produktbeskrivelse", "produktbeskrivning", "beschreibung", "produktbeschreibung", "descripcion", "descrizione", "omschrijving", "opis", "body", "bodyhtml"],
  "text:seo_title": ["seotitle", "metatitle", "pagetitle"],
  "text:seo_description": ["seodescription", "metadescription"],
  "text:safety_information": ["safetyinformation", "safetyinstructions", "warnings", "sikkerhetsinformasjon", "sakerhetsinformation", "sicherheitshinweise", "warnhinweise"],
  "variant:sku": ["sku", "itemnumber", "articlenumber", "artnr", "artikelnummer", "artikkelnummer", "varenummer", "varenr", "productnumber", "partnumber", "itemno", "itemsku", "itemid", "referencia", "reference"],
  "variant:gtin": ["gtin", "ean", "ean13", "barcode", "upc", "strekkode", "streckkod", "itemean", "itemgtin"],
  "variant:weight_grams": ["weight", "netweight", "grossweight", "vekt", "vikt", "gewicht", "poids", "peso", "waga", "weightg", "weightkg", "weightgrams"],
  "variant:hs_code": ["hscode", "hstariffcode", "tariffcode", "customscode", "tolltariff", "tulltaxa", "tolltariffnummer", "zolltarifnummer", "taric", "commoditycode", "cn8"],
  "variant:origin_country": ["countryoforigin", "origincountry", "origin", "opprinnelsesland", "ursprungsland", "herkunftsland", "paysdorigine", "paisdeorigen", "madein"],
  tags: ["tags", "keywords", "stikkord", "nokkelord", "nyckelord", "schlagworter", "motscles", "etiquetas"],
  categories: ["category", "categories", "kategori", "kategorier", "kategorie", "categorie", "categoria"],
  option: ["color", "colour", "farge", "farg", "farbe", "couleur", "colore", "kleur", "kolor", "size", "storrelse", "storlek", "grosse", "taille", "talla", "taglia", "maat", "rozmiar"],
};

/** Names that are a price, never proposed (D925 decision 3: prices stay the store's unless a person maps one). */
const PRICE_NAMES = ["price", "pris", "preis", "prix", "precio", "prezzo", "prijs", "cena", "listprice", "rrp", "msrp", "supplierprice", "costprice", "innpris", "utpris", "veiledendepris"];
const ENTITY_PREFIXES = ["product", "item", "variant", "article", "artikel", "sku"];

/** Whether a field is a price by its id or label (`ItemPrice`, *Veiledende pris*): never proposed, and never asked of the model. */
export const looksLikePrice = (field: SourceField): boolean =>
  namesOf(field).some((n) => PRICE_NAMES.includes(n) || PRICE_NAMES.some((p) => n.endsWith(p) && n.length - p.length <= 6));

export type Proposal = {
  rows: MappingRow[];
  /** How each mapped field was placed (`name`: by its id or label, `choices`: a variant field that tells variants apart, `model`: by the model). */
  how: Record<string, "name" | "choices" | "model">;
  /** Fields code could not place, for the model's closed question (or a person). */
  left: string[];
  /** Fields that look like a price: shown as *not used* until a person maps one with its market and VAT meaning. */
  prices: string[];
};

function namesOf(field: SourceField): string[] {
  const labels = typeof field.label === "string" ? [field.label] : Object.values(field.label);
  const out = new Set<string>();
  for (const raw of [field.id, ...labels]) {
    const n = normal(raw);
    if (n === "") continue;
    out.add(n);
    for (const pre of ENTITY_PREFIXES) if (n.startsWith(pre) && n.length > pre.length + 1) out.add(n.slice(pre.length));
  }
  return [...out];
}

/** The conversions a field needs for a target, from its type and its name (a weight in kg, a description in HTML). */
export function conversionsFor(field: SourceField, target: Target): Conversion[] {
  const names = namesOf(field).join(" ");
  if (field.type === "html" && (target.kind === "text" || target.kind === "field")) return [{ kind: "html_to_text" }];
  if (target.kind === "variant" && target.column === "weight_grams") {
    if (/kg|kilo/.test(names)) return [{ kind: "unit", from: "kg", to: "g" }];
    if (/lb|pound/.test(names)) return [{ kind: "unit", from: "lb", to: "g" }];
    return [{ kind: "number" }];
  }
  if (field.type === "text" && (target.kind === "tags" || target.kind === "categories")) return [{ kind: "split", separator: "," }];
  return [];
}

/**
 * A mapping proposed by code alone: each source field matched by its id or label to a target (`COLUMN_ALIASES` and `extraAliases`), the
 * variant fields whose values tell a product's variants apart (in `samples`) as its choices, at most three, most telling first, and every
 * language matched. What code cannot place is `left` for the model; a price is never proposed. Each target is given once, to the field
 * matched by its id before one matched by its label.
 */
export function proposeMapping(input: {
  fields: readonly SourceField[];
  ctx: ProductCsvContext;
  sourceLocales: readonly string[];
  samples?: readonly SourceProduct[];
  extraAliases?: Readonly<Record<string, readonly string[]>>;
}): { mapping: Mapping; proposal: Proposal } {
  const aliases = new Map<string, Set<string>>();
  for (const [target, names] of [...Object.entries(COLUMN_ALIASES), ...Object.entries(input.extraAliases ?? {})]) {
    const set = aliases.get(target) ?? new Set<string>();
    for (const n of names) set.add(normal(n));
    aliases.set(target, set);
  }
  const rows: MappingRow[] = [];
  const how: Proposal["how"] = {};
  const left: string[] = [];
  const prices: string[] = [];
  const given = new Set<string>();

  // Choices first: a variant field that differs between the variants of the sample products.
  const differs = new Map<string, number>();
  for (const p of input.samples ?? []) {
    if (p.variants.length < 2) continue;
    for (const f of input.fields) {
      if (f.level !== "variant" || !["choice", "text", "number"].includes(f.type)) continue;
      const seen = new Set(p.variants.map((v) => JSON.stringify(v.values[f.id] ?? null)));
      if (seen.size > 1) differs.set(f.id, (differs.get(f.id) ?? 0) + 1);
    }
  }
  const choiceFields = input.fields
    .filter((f) => differs.has(f.id) && (f.type === "choice" || namesOf(f).some((n) => aliases.get("option")?.has(n))))
    .sort((a, b) => (differs.get(b.id) ?? 0) - (differs.get(a.id) ?? 0))
    .slice(0, 3);
  const placed = new Set<string>();
  for (const f of choiceFields) {
    rows.push({ source: f.id, target: { kind: "option" }, owner: "source" });
    how[f.id] = "choices";
    placed.add(f.id);
  }

  // Then by name, ids before labels.
  const candidates: { field: SourceField; target: string; strength: number }[] = [];
  for (const f of input.fields) {
    if (placed.has(f.id)) continue;
    const names = namesOf(f);
    if (looksLikePrice(f)) {
      prices.push(f.id);
      continue;
    }
    for (const [target, set] of aliases) {
      if (target === "option") continue;
      const idHit = namesOf({ ...f, label: "" }).some((n) => set.has(n));
      const labelHit = names.some((n) => set.has(n));
      if (idHit || labelHit) candidates.push({ field: f, target, strength: idHit ? 2 : 1 });
    }
  }
  candidates.sort((a, b) => b.strength - a.strength);
  for (const c of candidates) {
    if (placed.has(c.field.id) || given.has(c.target)) continue;
    const target = parseTargetId(c.target);
    if (!target) continue;
    const level = targetLevel(target);
    if (level === "product" && c.field.level === "variant") continue;
    if (!typeFits(c.field.type, target, null, conversionsFor(c.field, target))) continue;
    const convert = conversionsFor(c.field, target);
    rows.push({ source: c.field.id, target, owner: "source", ...(convert.length ? { convert } : {}) });
    how[c.field.id] = "name";
    placed.add(c.field.id);
    given.add(c.target);
  }
  for (const f of input.fields) if (!placed.has(f.id) && !prices.includes(f.id)) left.push(f.id);

  const mapping: Mapping = {
    version: 1,
    rows,
    locales: matchLocales(input.sourceLocales, input.ctx.locales),
    pictures: "source",
    categories: "source",
  };
  return { mapping, proposal: { rows, how, left, prices } };
}

/** A target from its id, for the closed list (prices are never in it). */
export function parseTargetId(id: string): Target | null {
  if (id === "none" || id === "option" || id === "categories" || id === "tags") return { kind: id } as Target;
  const [kind, a, ...rest] = id.split(":");
  if (kind === "text" && (PRODUCT_TEXT_TARGETS as readonly string[]).includes(a)) return { kind: "text", column: a as TextTarget };
  if (kind === "variant" && (VARIANT_COLUMN_TARGETS as readonly string[]).includes(a)) return { kind: "variant", column: a as VariantColumnTarget };
  if (kind === "field" && (a === "product" || a === "variant") && rest.length > 0) return { kind: "field", entity: a, name: rest.join(":") };
  return null;
}

/**
 * The closed list a field may be sent to, for the dropdown and the model's question: the import's columns a source may fill, a choice,
 * the store's own fields, categories, tags, *make a new field* and none. Never a price.
 */
export function targetChoices(ctx: ProductCsvContext): string[] {
  return [
    ...PRODUCT_TEXT_TARGETS.map((c) => `text:${c}`),
    ...VARIANT_COLUMN_TARGETS.map((c) => `variant:${c}`),
    "option",
    "categories",
    "tags",
    ...(["product", "variant"] as const).flatMap((e) => addressableFields(ctx, e).filter((d) => isPlainField(d) && d.type !== "money").map((d) => `field:${e}:${d.name}`)),
    "new_field",
    "none",
  ];
}

/**
 * The model's answer, checked: for each field it was asked about, one target from the closed list, nothing else. A field it did not
 * answer, answered twice, or not asked about is dropped; an answer outside the list fails the whole answer (so a person maps by hand).
 */
export function parseModelAnswer(raw: unknown, asked: readonly string[], choices: readonly string[]): { ok: true; answers: Record<string, string> } | { ok: false } {
  const schema = z.object({ answers: z.array(z.object({ field: z.string().max(200), target: z.string().max(220) })).max(500) });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { ok: false };
  const allowed = new Set(choices);
  const askedSet = new Set(asked);
  const out: Record<string, string> = {};
  const twice = new Set<string>();
  for (const a of parsed.data.answers) {
    if (!allowed.has(a.target)) return { ok: false };
    if (!askedSet.has(a.field)) continue;
    if (Object.hasOwn(out, a.field)) twice.add(a.field);
    out[a.field] = a.target;
  }
  for (const f of twice) delete out[f];
  return { ok: true, answers: out };
}

/** A person's choice for one source field on the mapping screen: a target id (`targetChoices()`, or `price:XX`) and who keeps it. */
export type FieldChoice = { target: string; owner: Owner };

/**
 * The mapping a person chose on the mapping screen (D925, Lisa's *Every field*): each source field to its target and owner, with the
 * conversions the proposal would give it (`conversionsFor()`); the languages kept from the mapping they started from; pictures and categories
 * kept by their owner or not read. A target id outside the closed list is not used, and a price is always on the store's own VAT basis.
 * `checkMapping()` then says what is wrong with it, as with any mapping, before it is kept.
 */
export function mappingFromChoices(input: {
  fields: readonly SourceField[];
  choices: Readonly<Record<string, FieldChoice>>;
  pictures: Owner | "off";
  categories: Owner | "off";
  base: Mapping;
  ctx: ProductCsvContext;
}): Mapping {
  const includesVat = priceBasisOf(input.ctx.audience) === "incl_vat";
  const markets = new Set(input.ctx.markets.map((m) => m.code));
  const allowed = new Set(targetChoices(input.ctx));
  const rows: MappingRow[] = [];
  for (const field of input.fields) {
    const choice = input.choices[field.id];
    if (!choice) continue;
    const price = /^price:([A-Z]{2})$/.exec(choice.target);
    const target: Target | null = price
      ? markets.has(price[1])
        ? { kind: "price", market: price[1], includesVat }
        : null
      : allowed.has(choice.target)
        ? parseTargetId(choice.target)
        : null;
    if (!target || target.kind === "none") continue;
    const convert = conversionsFor(field, target);
    rows.push({ source: field.id, target, owner: choice.owner, ...(convert.length ? { convert } : {}) });
  }
  // Choices keep the order the person saw them in; the variant choices first, as the proposal puts them.
  rows.sort((a, b) => Number(b.target.kind === "option") - Number(a.target.kind === "option"));
  return { version: 1, rows, locales: { ...input.base.locales }, pictures: input.pictures, categories: input.categories };
}
