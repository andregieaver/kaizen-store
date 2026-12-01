import "server-only";

import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { mapProducts, targetId, type Mapping } from "@/lib/field-mapping";
import { CORE_TYPES, linksTo, productOf, type InriverEntityType } from "@/lib/inriver";
import { COPY_CHUNK, copyRunning, copyStateSchema, filesOf, knownOf, newCopy, withProblems, type CopyFile, type CopyState } from "@/lib/inriver-copy";
import type { ProductCsvContext } from "@/lib/product-csv";

import type { Membership } from "./auth";
import { audit } from "./auth";
import { IMPORTS_BUCKET, getJob, storageOf, type DataDeps } from "./data-job-store";
import { registerImport, startImportApply, startImportCheck, tickJob } from "./data-jobs";
import { getInriverConnection, inriverCredential, readInriverSample, walkChannel } from "./inriver";
import { entityTypes, fetchEntities, idsOfType, type InriverDeps } from "./inriver-client";
import { log } from "./log";
import { memberCan } from "./permissions";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * *Bring my products* (D925 step 4, `docs/pim-inriver.md` 5.1): the store's inRiver products, read a chunk at a time, mapped by the saved
 * mapping (`mapProducts()`), written as the product import's own files and handed to the import: registered, checked and applied one file
 * at a time (a store has one open import), new products as drafts. The copy writes no product itself: the import does, by its rules. Its
 * progress is `pim_connections.copy` (this module is its only writer), moved on by the page's own ticks under a short lease, so two tabs
 * never take the same step; `pim_links` (also only written here) records which store product each inRiver product became. The owner's.
 */

const OWNER = "owner" as const;
const LEASE_SECONDS = 90;
/** A tick stops starting new steps after this long, so a page's request ends in time. */
const TICK_MS = 20_000;

export type CopyDeps = InriverDeps & { data?: DataDeps; now?: () => Date };

const stateOf = (raw: unknown): CopyState | null => {
  const parsed = copyStateSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
};

/** The copy as the page shows it; null before the first. */
export async function inriverCopy(storeId: string): Promise<CopyState | null> {
  const row = await typedRow(z.object({ copy: z.unknown() }), sql`select copy from commerce.pim_connections where store_id = ${storeId}::uuid and source = 'inriver'`);
  return row ? stateOf(row.copy) : null;
}

async function saveState(storeId: string, state: CopyState): Promise<void> {
  await db().execute(sql`update commerce.pim_connections set copy = ${JSON.stringify(state)}::jsonb, updated_at = now() where store_id = ${storeId}::uuid and source = 'inriver'`);
}

/** Takes the copy's lease; the state to work on, or null when another tick has it or there is no copy under way. */
async function takeLease(storeId: string, now: Date): Promise<CopyState | null> {
  const until = new Date(now.getTime() + LEASE_SECONDS * 1000).toISOString();
  const row = await typedRow(
    z.object({ copy: z.unknown() }),
    sql`update commerce.pim_connections set copy = jsonb_set(copy, '{leaseUntil}', to_jsonb(${until}::text))
         where store_id = ${storeId}::uuid and source = 'inriver' and copy->>'status' = 'reading'
           and (copy->>'leaseUntil' is null or (copy->>'leaseUntil')::timestamptz < ${now.toISOString()}::timestamptz)
         returning copy`,
  );
  return row ? stateOf(row.copy) : null;
}

export type StartProblem = "not_owner" | "no_connection" | "not_mapped" | "running" | "unreachable" | "nothing";

/** Starts a copy: the products to bring (the channel's, or all), read now; the rest happens tick by tick. */
export async function startInriverCopy(member: Membership, deps: CopyDeps = {}): Promise<{ ok: true; products: number } | { ok: false; problem: StartProblem }> {
  if (!memberCan(member, OWNER)) return { ok: false, problem: "not_owner" };
  const storeId = member.store.id;
  const connection = await getInriverConnection(storeId);
  const cred = await inriverCredential(storeId);
  if (!connection || !cred) return { ok: false, problem: "no_connection" };
  if (connection.state !== "mapped" || !connection.mapping) return { ok: false, problem: "not_mapped" };
  if (copyRunning(await inriverCopy(storeId))) return { ok: false, problem: "running" };
  const types = await entityTypes(cred, deps);
  if (!types.ok) return { ok: false, problem: "unreachable" };
  let ids: number[];
  if (connection.channelId) {
    const walked = await walkChannel(cred, types.value, Number(connection.channelId), 20000, deps);
    if (!walked.ok) return { ok: false, problem: "unreachable" };
    ids = [...walked.value.products.keys()];
  } else {
    const all = await idsOfType(cred, CORE_TYPES.product, deps);
    if (!all.ok) return { ok: false, problem: "unreachable" };
    ids = all.value.slice(0, 20000);
  }
  if (ids.length === 0) return { ok: false, problem: "nothing" };
  const sample = await readInriverSample(storeId, deps);
  if (!sample.ok) return { ok: false, problem: "unreachable" };
  await saveState(storeId, newCopy(ids, sample.value.fields, (deps.now ?? (() => new Date()))()));
  await audit(member.account.id, storeId, "integration.inriver_copy_started", { products: ids.length, channelId: connection.channelId });
  return { ok: true, products: ids.length };
}

/** The store's products as the copy matches them: linked ones by the inRiver id, and every SKU's product. */
async function storeProducts(storeId: string): Promise<{ linked: Map<string, string | null>; skuOwners: Map<string, string>; handles: Set<string> }> {
  const links = await typedRows(
    z.object({ entity_id: col.text, handle: col.textOrNull }),
    sql`select l.entity_id, p.handle from commerce.pim_links l left join commerce.products p on p.id = l.product_id where l.store_id = ${storeId}::uuid`,
  );
  const skus = await typedRows(
    z.object({ sku: col.text, handle: col.text }),
    sql`select v.sku, p.handle from commerce.product_variants v join commerce.products p on p.id = v.product_id where p.store_id = ${storeId}::uuid and v.sku <> ''`,
  );
  const handles = await typedRows(z.object({ handle: col.text }), sql`select handle from commerce.products where store_id = ${storeId}::uuid`);
  return {
    linked: new Map(links.map((l) => [l.entity_id, l.handle])),
    skuOwners: new Map(skus.map((s) => [s.sku.toLowerCase(), s.handle])),
    handles: new Set(handles.map((h) => h.handle)),
  };
}

/** Reads, maps and files the next chunk of products. */
async function readChunk(member: Membership, state: CopyState, mapping: Mapping, ctx: ProductCsvContext, channelId: string | null, deps: CopyDeps): Promise<CopyState> {
  const storeId = member.store.id;
  const cred = await inriverCredential(storeId);
  if (!cred) return { ...state, waiting: "no_connection" };
  const types = await entityTypes(cred, deps);
  if (!types.ok) return { ...state, waiting: types.failure.key };
  const chunk = state.ids.slice(state.offset, state.offset + COPY_CHUNK);
  const paths = channelId ? await pathsOf(cred, types.value, Number(channelId), deps) : new Map<number, string[][]>();
  const linkTypes = [...linksTo(types.value, CORE_TYPES.product, "item"), ...linksTo(types.value, CORE_TYPES.product, "resource")];
  const fetched = await fetchEntities(cred, chunk, linkTypes, deps);
  if (!fetched.ok) return { ...state, waiting: fetched.failure.key };
  const products = fetched.value.map((e) => productOf(e, paths.get(e.entityId) ?? []));

  const store = await storeProducts(storeId);
  const skuRow = mapping.rows.find((r) => targetId(r.target) === "variant:sku");
  const skuField = typeof skuRow?.source === "string" ? skuRow.source : (skuRow?.source[0] ?? "");
  const { known, skipped, problems: matchProblems } = knownOf(products, store, skuField);
  const wanted = products.filter((p) => !skipped.includes(p.id) && !matchProblems.some((m) => m.product === p.id));
  const result = mapProducts({ mapping, fields: state.fields, products: wanted, ctx, known, takenHandles: store.handles });

  let next: CopyState = { ...state, offset: state.offset + chunk.length, waiting: null, counts: { ...state.counts, skipped: state.counts.skipped + skipped.length } };
  next = withProblems(next, [...matchProblems, ...result.problems]);
  if (result.batches.length === 0) return next;
  const storage = storageOf(deps.data ?? {});
  if (!storage) return { ...state, waiting: "storage" };
  const folder = `${storeId}/${randomUUID()}`;
  const files = filesOf(result.batches, known, (i) => `${folder}/inriver-${state.offset}-${i}.csv`);
  for (const f of files) {
    if (!(await storage.upload(IMPORTS_BUCKET, f.file.path, new TextEncoder().encode(f.text), "text/csv"))) return { ...state, waiting: "storage" };
  }
  return { ...next, pending: [...next.pending, ...files.map((f) => f.file)] };
}

/** The node paths of the channel's products (one walk per chunk read; the walk is a few batched fetches). */
async function pathsOf(cred: { host: string; key: string }, types: InriverEntityType[], channelId: number, deps: CopyDeps): Promise<Map<number, string[][]>> {
  const walked = await walkChannel(cred, types, channelId, 20000, deps);
  return walked.ok ? walked.value.products : new Map();
}

/** After a file's import: each of its inRiver products linked to the store product it is now (by its handle). */
async function linkFile(storeId: string, file: CopyFile): Promise<void> {
  for (const [entityId, handle] of Object.entries(file.entities)) {
    await db().execute(sql`
      insert into commerce.pim_links (store_id, entity_id, product_id)
      select ${storeId}::uuid, ${entityId}, (select id from commerce.products where store_id = ${storeId}::uuid and handle = ${handle})
      on conflict (store_id, entity_id) do update set
        product_id = coalesce(excluded.product_id, pim_links.product_id), last_seen_at = now()
    `);
  }
}

/** The import's outcomes of a job's products. */
async function outcomesOf(jobId: string): Promise<Record<string, number>> {
  const rows = await typedRows(
    z.object({ outcome: col.text, n: col.int }),
    sql`select outcome, count(*)::int as n from commerce.data_job_items where job_id = ${jobId}::uuid and kind = 'product' group by outcome`,
  );
  return Object.fromEntries(rows.map((r) => [r.outcome, r.n]));
}

/** One step of the current file: check it, apply it, wait for it, or take its outcome. Answers whether to go on in this tick. */
async function stepCurrent(member: Membership, state: CopyState, deps: CopyDeps): Promise<{ state: CopyState; goOn: boolean }> {
  const current = state.current!;
  const data = deps.data ?? {};
  const job = await getJob(member.store.id, current.jobId);
  if (!job) return { state: { ...state, current: null, jobs: [...state.jobs, { jobId: current.jobId, mode: current.mode, outcome: "failed" }] }, goOn: true };
  switch (job.status) {
    case "uploaded": {
      const checked = await startImportCheck(member, job.id, { mode: current.mode, unpublishable: "draft", missingVariants: "keep", redirects: false }, data);
      return checked.ok ? { state, goOn: true } : { state: { ...state, waiting: "check_refused" }, goOn: false };
    }
    case "checked": {
      const applied = await startImportApply(member, job.id, data);
      if (applied.ok) return { state, goOn: true };
      // Nothing in the file could be applied (every product had a problem): the file is done, its problems are the import's.
      const outcomes = await outcomesOf(job.id);
      return { state: { ...state, current: null, counts: { ...state.counts, failed: state.counts.failed + (outcomes.failed ?? 0) + (outcomes.checked ?? 0) }, jobs: [...state.jobs, { jobId: job.id, mode: current.mode, outcome: "failed" }] }, goOn: true };
    }
    case "checking":
    case "queued":
    case "running":
      await tickJob(member, job.id, data);
      return { state, goOn: true };
    case "done": {
      await linkFile(member.store.id, current);
      const o = await outcomesOf(job.id);
      const counts = {
        ...state.counts,
        created: state.counts.created + (current.mode === "create" ? (o.created ?? 0) + (o.drafted ?? 0) : 0),
        updated: state.counts.updated + (current.mode === "update" ? (o.updated ?? 0) + (o.drafted ?? 0) : 0),
        unchanged: state.counts.unchanged + (o.unchanged ?? 0),
        failed: state.counts.failed + (o.failed ?? 0),
      };
      return { state: { ...state, current: null, counts, jobs: [...state.jobs, { jobId: job.id, mode: current.mode, outcome: "done" }] }, goOn: true };
    }
    default:
      return { state: { ...state, current: null, jobs: [...state.jobs, { jobId: job.id, mode: current.mode, outcome: job.status as "failed" | "cancelled" | "expired" }] }, goOn: true };
  }
}

/**
 * Moves the copy on for up to `TICK_MS`, under its lease: the current file through the import, the next file registered, the next chunk
 * read, or the copy finished. Answers the state as it is now. `ctx` is the store's product file context (`csvContextFor()`).
 */
export async function advanceInriverCopy(member: Membership, ctx: ProductCsvContext, deps: CopyDeps = {}): Promise<CopyState | null> {
  if (!memberCan(member, OWNER)) return null;
  const storeId = member.store.id;
  const now = deps.now ?? (() => new Date());
  const started = now().getTime();
  let state = await takeLease(storeId, now());
  if (!state) return inriverCopy(storeId);
  const connection = await getInriverConnection(storeId);
  if (!connection?.mapping) {
    state = { ...state, status: "failed", waiting: "no_connection", finishedAt: now().toISOString() };
  } else {
    try {
      while (now().getTime() - started < TICK_MS) {
        if (state.current) {
          const step = await stepCurrent(member, state, deps);
          state = step.state;
          if (!step.goOn) break;
          continue;
        }
        if (state.pending.length > 0) {
          const file: CopyFile = state.pending[0];
          const rest: CopyFile[] = state.pending.slice(1);
          const registered = await registerImport(member, { path: file.path, name: "inriver.csv" }, deps.data ?? {});
          // Another import is open (the owner's own file): wait for it.
          if (!registered.ok) {
            state = { ...state, waiting: "busy" };
            break;
          }
          state = { ...state, pending: rest, current: { ...file, jobId: registered.jobId }, waiting: null };
          continue;
        }
        if (state.offset < state.ids.length) {
          const before = state.offset;
          state = await readChunk(member, state, connection.mapping, ctx, connection.channelId, deps);
          if (state.offset === before) break;
          continue;
        }
        state = { ...state, status: "done", finishedAt: now().toISOString(), waiting: null };
        await audit(member.account.id, storeId, "integration.inriver_copy_done", { ...state.counts, problems: state.problemCount });
        break;
      }
    } catch (error) {
      log("error", "inriver.copy_failed", { storeId }, error);
      state = { ...state, waiting: "error" };
    }
  }
  await saveState(storeId, { ...state, leaseUntil: null });
  return { ...state, leaseUntil: null };
}
