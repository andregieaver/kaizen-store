/**
 * The copy of a PIM's products into a store (D925 step 4, `docs/pim-inriver.md` 5.1 and 6.4), pure: the copy's state as
 * `pim_connections.copy` keeps it, a mapped batch as the product import's own file, and which store products the PIM's products already
 * are. The server (`src/server/inriver-copy.ts`) reads, writes the files and drives the import's register, check and apply one batch at a
 * time; the import writes every product, by its own rules (D165).
 */
import { z } from "zod";

import { writeCsv } from "./csv";
import { SOURCE_FIELD_TYPES, type Known, type MappedBatch, type MappingProblem, type SourceField, type SourceProduct } from "./field-mapping";

/** Products read from the PIM per step: one step reads, maps and files them. */
export const COPY_CHUNK = 100;
/** The most problems kept to show (the rest are counted). */
export const COPY_PROBLEMS_KEPT = 200;

const handleOf = z.string().min(1).max(200);
const fileSchema = z.object({
  path: z.string().min(1).max(400),
  mode: z.enum(["create", "update"]),
  /** Each PIM product in the file, by its id, with the store handle it has or will have. */
  entities: z.record(z.string().regex(/^[0-9]{1,12}$/), handleOf),
  /** Each one's content hash, kept on its link once the import has it, so the next sync passes it while it is the same. */
  hashes: z.record(z.string().regex(/^[0-9]{1,12}$/), z.string().regex(/^[0-9a-f]{64}$/)).default({}),
});
export type CopyFile = z.infer<typeof fileSchema>;

const fieldSchema = z.object({
  id: z.string().min(1).max(200),
  level: z.enum(["product", "variant"]),
  type: z.enum(SOURCE_FIELD_TYPES),
  label: z.union([z.string().max(300), z.record(z.string().max(20), z.string().max(300))]),
  localized: z.boolean(),
  choices: z.array(z.object({ key: z.string().max(200), words: z.record(z.string().max(20), z.string().max(300)) })).max(2000).optional(),
}) satisfies z.ZodType<SourceField>;

export const copyStateSchema = z.object({
  /**
   * `first`: every product is given to the import (the owner's *Bring my products*); `sync`: only what changed (the scheduled one);
   * `archive`: the products that left the channel archived, at the owner's press.
   */
  kind: z.enum(["first", "sync", "archive"]).default("first"),
  status: z.enum(["reading", "done", "failed"]),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
  /** The PIM product ids to bring, in order, and how many are read so far. */
  ids: z.array(z.number().int().nonnegative()).max(20000),
  /** The model's fields as read when the copy started (typed from that sample), so every chunk is mapped against the same fields. */
  fields: z.array(fieldSchema).max(1000),
  offset: z.number().int().nonnegative(),
  /** Files read and not yet given to the import, in order. */
  pending: z.array(fileSchema).max(500),
  /** The file the import has now. */
  current: fileSchema.extend({ jobId: z.uuid() }).nullable(),
  jobs: z.array(z.object({ jobId: z.uuid(), mode: z.enum(["create", "update"]), outcome: z.enum(["done", "failed", "cancelled", "expired"]) })).max(500),
  counts: z.object({ created: z.number().int(), updated: z.number().int(), unchanged: z.number().int(), failed: z.number().int(), skipped: z.number().int() }),
  problems: z.array(z.object({ code: z.string().max(60), product: z.string().max(20).optional(), field: z.string().max(200).optional() })).max(COPY_PROBLEMS_KEPT),
  problemCount: z.number().int().nonnegative(),
  /** Why the copy waits or stopped, as a stable key (`busy`: another import is open; `storage`; a failure's key). */
  waiting: z.string().max(60).nullable(),
  leaseUntil: z.string().nullable(),
});
export type CopyState = z.infer<typeof copyStateSchema>;

export function newCopy(ids: readonly number[], fields: readonly SourceField[], now: Date, kind: CopyState["kind"] = "first"): CopyState {
  return {
    kind,
    status: "reading",
    startedAt: now.toISOString(),
    finishedAt: null,
    ids: [...ids],
    fields: fields.map(({ choices, label, ...rest }) => ({
      ...rest,
      label: typeof label === "string" ? label : { ...label },
      ...(choices ? { choices: choices.map((c) => ({ key: c.key, words: { ...c.words } })) } : {}),
    })),
    offset: 0,
    pending: [],
    current: null,
    jobs: [],
    counts: { created: 0, updated: 0, unchanged: 0, failed: 0, skipped: 0 },
    problems: [],
    problemCount: 0,
    waiting: null,
    leaseUntil: null,
  };
}

/** What the page shows of a copy, as one short string: the page redraws when it changes (`RefreshWhile`). */
export const copyFingerprint = (state: CopyState | null): string | null =>
  state ? [state.status, state.offset, state.jobs.length, state.current?.jobId ?? "", state.waiting ?? "", state.counts.created, state.counts.updated].join(":") : null;

/** Whether a copy is under way (a new one waits for it). */
export const copyRunning = (state: CopyState | null): boolean => state !== null && state.status === "reading";

/** Problems kept up to `COPY_PROBLEMS_KEPT`, all counted. */
export function withProblems(state: CopyState, problems: readonly (MappingProblem | { code: string; product?: string })[]): CopyState {
  const room = COPY_PROBLEMS_KEPT - state.problems.length;
  const kept = problems.slice(0, Math.max(0, room)).map((p) => ({ code: p.code, ...(p.product ? { product: p.product } : {}), ...("field" in p && p.field ? { field: p.field } : {}) }));
  return { ...state, problems: [...state.problems, ...kept], problemCount: state.problemCount + problems.length };
}

/**
 * A batch as the product import's own file (Kaizena Flow's format): its columns, handle first, then a row per neutral row. `variant_id` is
 * always a column (blank where a variant is found by its SKU), so the import knows the file for its own by its handle, SKU and variant id.
 */
export function batchFile(batch: MappedBatch): string {
  const columns = ["handle", ...[...new Set([...batch.columns, "variant_id"])].filter((c) => c !== "handle").sort()];
  return writeCsv([columns, ...batch.rows.map((r) => columns.map((c) => r.v[c] ?? ""))]);
}

export type StoreProducts = {
  /** The store's products the PIM's are linked to, by the PIM's id: the product's handle now, or null where the store deleted it. */
  linked: ReadonlyMap<string, string | null>;
  /** The handle of the product each SKU of the store is on, by the SKU lower-cased. */
  skuOwners: ReadonlyMap<string, string>;
};

/**
 * Which store product each PIM product is (6.4, 6.5): the one it is linked to; else the one whose variant has one of its Items' SKUs, when
 * all its matched SKUs are on that one product; else none (a new product). A product the store deleted is skipped; one whose SKUs are on two
 * store products is a problem and skipped.
 */
export function knownOf(products: readonly SourceProduct[], store: StoreProducts, skuField: string): { known: Map<string, Known>; skipped: string[]; problems: { code: string; product: string }[] } {
  const known = new Map<string, Known>();
  const skipped: string[] = [];
  const problems: { code: string; product: string }[] = [];
  for (const p of products) {
    if (store.linked.has(p.id)) {
      const handle = store.linked.get(p.id);
      if (handle) known.set(p.id, { handle, variants: new Map() });
      else skipped.push(p.id);
      continue;
    }
    const handles = new Set(
      p.variants.flatMap((v) => {
        const sku = v.values[skuField];
        const owner = typeof sku === "string" ? store.skuOwners.get(sku.trim().toLowerCase()) : undefined;
        return owner ? [owner] : [];
      }),
    );
    if (handles.size === 1) known.set(p.id, { handle: [...handles][0], variants: new Map() });
    else if (handles.size > 1) problems.push({ code: "product.sku_in_two_products", product: p.id });
  }
  return { known, skipped, problems: problems.filter((x) => !skipped.includes(x.product)) };
}

/** The files of a step's batches: each with the PIM products it holds, the handle each has or will have, and its content hash. */
export function filesOf(batches: readonly MappedBatch[], known: ReadonlyMap<string, Known>, pathOf: (i: number) => string, hashes: ReadonlyMap<string, string> = new Map()): { file: CopyFile; text: string }[] {
  return batches.map((batch, i) => ({
    file: {
      path: pathOf(i),
      mode: batch.mode,
      entities: Object.fromEntries(batch.products.map((id) => [id, batch.handles[id] ?? known.get(id)?.handle ?? ""]).filter(([, h]) => h !== "")),
      hashes: Object.fromEntries(batch.products.flatMap((id) => (hashes.has(id) ? [[id, hashes.get(id)!]] : []))),
    },
    text: batchFile(batch),
  }));
}

/** A value with its object keys in order, so the same content always reads the same. */
function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value as object).sort().map((k) => [k, sorted((value as Record<string, unknown>)[k])]));
  return value;
}

/**
 * What a product's content hash is made of (the server hashes it): everything read for it (its values, variants, pictures and category
 * paths) and the mapping it is read with, so a changed mapping makes every product changed.
 */
export const canonicalProduct = (p: SourceProduct, mapping: unknown): string => JSON.stringify(sorted({ product: p, mapping }));

/** How long after a copy ends the next sync is due. */
export const SYNC_EVERY_MINUTES = 15;

/** Whether a store's sync is due: after a copy has ended (the first is the owner's own press), every `SYNC_EVERY_MINUTES`; a running one goes on. */
export function syncDue(state: CopyState | null, now: Date): boolean {
  if (!state) return false;
  if (state.status === "reading") return true;
  return state.finishedAt !== null && now.getTime() - new Date(state.finishedAt).getTime() >= SYNC_EVERY_MINUTES * 60_000;
}
