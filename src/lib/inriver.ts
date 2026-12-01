/**
 * inRiver as the mapping engine reads it (D925, `docs/pim-inriver.md` 3 and 5), pure: the REST API's addresses and answers, a pasted key
 * and host, and inRiver's entities turned into the engine's neutral source (`src/lib/field-mapping.ts`).
 *
 * What is known and from where. The routes, the `X-inRiver-APIKey` header, the query's `systemCriteria` and the fetch's `objects` and
 * `outbound` are those of Umbraco's open-source inRiver client (`umbraco/Umbraco.Cms.Integrations`, `PIM.Inriver`, read 1 December 2026);
 * the EU host is from Umbraco's guide. Not yet confirmed (spike S1 of the plan, with a sandbox): other regions' hosts; the data type and
 * CVL of a field (the model's answer as Umbraco reads it carries neither, so a field's type is read from sample values); the link types'
 * names (a link type whose id names an Item, a Resource, a ChannelNode or a Product is taken as that); a LocaleString's shape (an object
 * of language to text). Each guess is one function here, so S1 changes it in one place.
 */
import { z } from "zod";

import type { SourceField, SourceFieldType, SourcePicture, SourceProduct, SourceValue } from "./field-mapping";

/** inRiver's API hosts: `api{region}.productmarketingcloud.com`. The database holds the same pattern (`pim_connections_host`). */
export const INRIVER_HOST_PATTERN = /^api[a-z0-9-]{1,20}\.productmarketingcloud\.com$/;

/** The hosts tried for a key, in order: the EU's first (our stores sell in the EU). Others are added from spike S1. */
export const INRIVER_HOSTS = ["apieuw.productmarketingcloud.com"] as const;

/** Every path the client calls: constants of the code, never built from input. */
export const INRIVER_PATHS = {
  entityTypes: "/api/v1.0.0/model/entitytypes",
  query: "/api/v1.0.0/query",
  fetchData: "/api/v1.0.1/entities:fetchdata",
} as const;

/** Ids per `entities:fetchdata` call, and the sample a proposal reads. */
export const FETCH_BATCH = 50;
export const SAMPLE_PRODUCTS = 20;

/** A pasted key: what is left after spaces, a header name or quotes someone copied with it. */
export function readPastedKey(text: string): { ok: true; key: string } | { ok: false; problem: "not_a_key" } {
  const key = text
    .trim()
    .replace(/^x-inriver-apikey\s*[:=]\s*/i, "")
    .replace(/^["']|["']$/g, "")
    .trim();
  return /^[A-Za-z0-9+/=_.-]{16,200}$/.test(key) ? { ok: true, key } : { ok: false, problem: "not_a_key" };
}

/** The last characters of a key, to show which one is kept. */
export const keyHint = (key: string): string => `…${key.slice(-4)}`;

/** An inRiver API host from what a person typed (a host, or an address such as the Swagger page's), or null when it is not one. */
export function readHost(text: string): string | null {
  const raw = text.trim().toLowerCase();
  if (raw === "") return null;
  let host = raw;
  try {
    host = new URL(raw.includes("://") ? raw : `https://${raw}`).hostname;
  } catch {
    return null;
  }
  return INRIVER_HOST_PATTERN.test(host) ? host : null;
}

// ---------------------------------------------------------------------------
// Answers
// ---------------------------------------------------------------------------

const words = z.union([z.string(), z.record(z.string(), z.string().nullable())]).nullish();

export const entityTypesAnswer = z.array(
  z.object({
    id: z.string().min(1).max(100),
    name: words,
    fieldTypes: z
      .array(z.object({ fieldTypeId: z.string().min(1).max(200), fieldTypeDisplayName: words, fieldTypeDescription: words }))
      .nullish()
      .transform((v) => v ?? []),
    outboundLinkTypes: z
      .array(z.string().max(200))
      .nullish()
      .transform((v) => v ?? []),
  }),
);
export type InriverEntityType = z.infer<typeof entityTypesAnswer>[number];

export const queryAnswer = z.object({ count: z.number().int().nullish(), entityIds: z.array(z.number().int().nonnegative()).nullish().transform((v) => v ?? []) });

export type InriverEntity = {
  entityId: number;
  linkTypeId?: string | null;
  summary?: { displayName?: string | null; description?: string | null; resourceUrl?: string | null } | null;
  fieldValues?: { fieldTypeId: string; value?: unknown }[] | null;
  outbound?: InriverEntity[] | null;
};
const entity: z.ZodType<InriverEntity> = z.lazy(() =>
  z.object({
    entityId: z.number().int().nonnegative(),
    linkTypeId: z.string().max(200).nullish(),
    summary: z.object({ displayName: z.string().nullish(), description: z.string().nullish(), resourceUrl: z.string().nullish() }).nullish(),
    fieldValues: z.array(z.object({ fieldTypeId: z.string().max(200), value: z.unknown().optional() })).nullish(),
    outbound: z.array(entity).nullish(),
  }),
);
export const fetchDataAnswer = z.array(entity);

/** The body of a query for every entity of a type (Umbraco's `systemCriteria`). */
export const queryOfType = (entityTypeId: string) => ({ systemCriteria: [{ type: "EntityTypeId", value: entityTypeId, operator: "Equal" }] });

/** The body of a fetch of entities' summaries and field values, with their outbound links of the given types when any are named. */
export function fetchBody(ids: readonly number[], linkTypeIds: readonly string[] = []) {
  return {
    entityIds: [...ids],
    objects: "EntitySummary,FieldValues",
    fieldTypeIds: "",
    ...(linkTypeIds.length > 0 ? { outbound: { linkTypeIds: linkTypeIds.join(","), objects: "EntitySummary,FieldValues", linkEntityObjects: "FieldValues" } } : {}),
  };
}

// ---------------------------------------------------------------------------
// The model
// ---------------------------------------------------------------------------

/** The entity types the bridge reads, by inRiver's core names (D925 3.1). */
export const CORE_TYPES = { product: "Product", item: "Item", resource: "Resource", channel: "Channel", node: "ChannelNode" } as const;

/** Whether the model has what the bridge needs: Products and Items. */
export const modelFits = (types: readonly InriverEntityType[]): boolean => types.some((t) => t.id === CORE_TYPES.product) && types.some((t) => t.id === CORE_TYPES.item);

/** What a link type leads to, by its name [U until S1]: `ProductItem` to Items, `ProductResource` to Resources, `ChannelNodeProduct` to Products. */
export function linkLeadsTo(linkTypeId: string): "item" | "resource" | "node" | "product" | null {
  const id = linkTypeId.toLowerCase();
  if (id.endsWith("item")) return "item";
  if (id.endsWith("resource")) return "resource";
  if (id.endsWith("channelnode") || id.endsWith("node")) return "node";
  if (id.endsWith("product")) return "product";
  return null;
}

/** A type's outbound link types that lead to a kind of entity. */
export const linksTo = (types: readonly InriverEntityType[], from: string, kind: NonNullable<ReturnType<typeof linkLeadsTo>>): string[] =>
  (types.find((t) => t.id === from)?.outboundLinkTypes ?? []).filter((l) => linkLeadsTo(l) === kind);

// ---------------------------------------------------------------------------
// Entities to the neutral source
// ---------------------------------------------------------------------------

const isWords = (v: unknown): v is Record<string, string | null> =>
  typeof v === "object" && v !== null && !Array.isArray(v) && Object.values(v).every((x) => x === null || typeof x === "string");

/** A field value as the engine reads it: a text per language, a list, a number, a yes or no or a text; anything else is no value. */
export function valueOf(raw: unknown): SourceValue {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "string" || typeof raw === "boolean") return raw;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (Array.isArray(raw)) return raw.every((x) => typeof x === "string") ? (raw as string[]) : null;
  // A LocaleString as a list of { language, value } pairs [U], or as an object of language to text.
  if (isWords(raw)) return raw;
  return null;
}

const valuesOf = (e: InriverEntity): Record<string, SourceValue> => Object.fromEntries((e.fieldValues ?? []).map((f) => [f.fieldTypeId, valueOf(f.value)]));

/** The languages the sample's texts carry. */
export function localesOf(products: readonly InriverEntity[]): string[] {
  const out = new Set<string>();
  const visit = (e: InriverEntity) => {
    for (const f of e.fieldValues ?? []) if (isWords(f.value)) for (const l of Object.keys(f.value)) out.add(l);
    for (const o of e.outbound ?? []) visit(o);
  };
  products.forEach(visit);
  return [...out].sort();
}

/** A field's type from its sample values: words per language, HTML, a number, a yes or no, a list, else text. */
function typeOf(values: readonly SourceValue[]): { type: SourceFieldType; localized: boolean } {
  const present = values.filter((v) => v !== null && v !== "");
  const texts = present.flatMap((v) => (typeof v === "string" ? [v] : isWords(v as unknown) ? Object.values(v as Record<string, string | null>).filter((x): x is string => !!x) : []));
  const html = texts.some((t) => /<\/?(p|br|ul|ol|li|b|strong|em|i|h[1-6]|div|span)\b[^>]*>/i.test(t));
  if (present.length > 0 && present.every((v) => isWords(v as unknown))) return { type: html ? "html" : "text", localized: true };
  if (present.length > 0 && present.every((v) => typeof v === "number")) return { type: "number", localized: false };
  if (present.length > 0 && present.every((v) => typeof v === "boolean")) return { type: "boolean", localized: false };
  if (present.length > 0 && present.every((v) => Array.isArray(v))) return { type: "choices", localized: false };
  return { type: html ? "html" : "text", localized: false };
}

/** The Product and Item fields as the engine's source fields, typed from the sample (Products with their Items as `outbound`). */
export function fieldsOf(types: readonly InriverEntityType[], sample: readonly InriverEntity[]): SourceField[] {
  const items = sample.flatMap((p) => (p.outbound ?? []).filter((o) => o.linkTypeId && linkLeadsTo(o.linkTypeId) === "item"));
  const out: SourceField[] = [];
  for (const [typeId, level, entities] of [
    [CORE_TYPES.product, "product", sample],
    [CORE_TYPES.item, "variant", items],
  ] as const) {
    const type = types.find((t) => t.id === typeId);
    for (const f of type?.fieldTypes ?? []) {
      const values = entities.map((e) => valueOf(e.fieldValues?.find((v) => v.fieldTypeId === f.fieldTypeId)?.value));
      const label = typeof f.fieldTypeDisplayName === "string" ? f.fieldTypeDisplayName : f.fieldTypeDisplayName ? (Object.fromEntries(Object.entries(f.fieldTypeDisplayName).filter(([, v]) => !!v)) as Record<string, string>) : f.fieldTypeId;
      out.push({ id: f.fieldTypeId, level, label, ...typeOf(values) });
    }
  }
  return out;
}

/** A Resource's picture, when its address is an https one (a picture is fetched later only through `safeFetch()`). */
function pictureOf(e: InriverEntity): SourcePicture | null {
  const url = e.summary?.resourceUrl ?? "";
  try {
    return new URL(url).protocol === "https:" ? { url } : null;
  } catch {
    return null;
  }
}

/** A Product with its outbound Items and Resources as the engine's source product, and the category paths it sits under. */
export function productOf(e: InriverEntity, categories: readonly (readonly string[])[] = []): SourceProduct {
  const outbound = e.outbound ?? [];
  const leads = (o: InriverEntity) => (o.linkTypeId ? linkLeadsTo(o.linkTypeId) : null);
  return {
    id: String(e.entityId),
    values: valuesOf(e),
    variants: outbound.filter((o) => leads(o) === "item").map((o) => ({ id: String(o.entityId), values: valuesOf(o) })),
    pictures: outbound.filter((o) => leads(o) === "resource").flatMap((o) => pictureOf(o) ?? []),
    categories,
  };
}

/** A channel or node's name: its summary's display name, else its id. */
export const nameOf = (e: InriverEntity): string => (e.summary?.displayName ?? "").trim().slice(0, 200) || `#${e.entityId}`;
