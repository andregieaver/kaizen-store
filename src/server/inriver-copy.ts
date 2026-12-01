import "server-only";

import { createHash, randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { mapProducts, targetId, type Mapping } from "@/lib/field-mapping";
import { CORE_TYPES, linksTo, productOf, type InriverEntityType } from "@/lib/inriver";
import { COPY_CHUNK, canonicalProduct, copyRunning, copyStateSchema, filesOf, knownOf, newCopy, syncDue, withProblems, type CopyFile, type CopyState } from "@/lib/inriver-copy";
import type { ProductCsvContext } from "@/lib/product-csv";

import type { Membership } from "./auth";
import { audit, passMembership } from "./auth";
import { jobReport } from "./cache-events";
import { IMPORTS_BUCKET, getJob, storageOf, type DataDeps } from "./data-job-store";
import { cancelJob, registerImport, startImportApply, startImportCheck, tickJob } from "./data-jobs";
import { getInriverConnection, inriverCredential, readInriverSample, walkChannel } from "./inriver";
import { csvContextFor } from "./product-data";
import { getEditorContext } from "./products";
import { entityTypes, fetchEntities, idsOfType, type InriverDeps } from "./inriver-client";
import { log } from "./log";
import { memberCan } from "./permissions";
import { pgTextArray } from "./pg-arrays";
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
export async function startInriverCopy(member: Membership, deps: CopyDeps = {}, kind: CopyState["kind"] = "first"): Promise<{ ok: true; products: number } | { ok: false; problem: StartProblem }> {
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
  await saveState(storeId, newCopy(ids, sample.value.fields, (deps.now ?? (() => new Date()))(), kind));
  // The owner's own press is audited; the scheduled sync is the connection doing what it was set up to do, and says so only when it ends.
  if (kind === "first") await audit(member.account.id, storeId, "integration.inriver_copy_started", { products: ids.length, channelId: connection.channelId });
  return { ok: true, products: ids.length };
}

/** The store's products as the copy matches them: linked ones by the inRiver id, and every SKU's product. */
async function storeProducts(storeId: string): Promise<{ linked: Map<string, string | null>; hashes: Map<string, string>; overrides: Map<string, Set<string>>; skuOwners: Map<string, string>; handles: Set<string> }> {
  const links = await typedRows(
    z.object({ entity_id: col.text, handle: col.textOrNull, content_hash: col.textOrNull, overrides: z.array(z.string()) }),
    sql`select l.entity_id, p.handle, l.content_hash, l.overrides from commerce.pim_links l left join commerce.products p on p.id = l.product_id where l.store_id = ${storeId}::uuid`,
  );
  const skus = await typedRows(
    z.object({ sku: col.text, handle: col.text }),
    sql`select v.sku, p.handle from commerce.product_variants v join commerce.products p on p.id = v.product_id where p.store_id = ${storeId}::uuid and v.sku <> ''`,
  );
  const handles = await typedRows(z.object({ handle: col.text }), sql`select handle from commerce.products where store_id = ${storeId}::uuid`);
  return {
    linked: new Map(links.map((l) => [l.entity_id, l.handle])),
    hashes: new Map(links.flatMap((l) => (l.content_hash && l.handle ? [[l.entity_id, l.content_hash] as const] : []))),
    overrides: new Map(links.filter((l) => l.overrides.length > 0).map((l) => [l.entity_id, new Set(l.overrides)])),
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
  // What the store keeps its own version of is part of the hash: a field given back to inRiver is read again at the next sync.
  const hashes = new Map(products.map((p) => [p.id, createHash("sha256").update(canonicalProduct(p, { mapping, overrides: [...(store.overrides.get(p.id) ?? [])].sort() })).digest("hex")]));
  // A sync passes a linked product read the same as last time: the store has it as it was brought.
  const same = state.kind === "sync" ? products.filter((p) => store.hashes.get(p.id) === hashes.get(p.id)).map((p) => p.id) : [];
  const wanted = products.filter((p) => !skipped.includes(p.id) && !same.includes(p.id) && !matchProblems.some((m) => m.product === p.id));
  const result = mapProducts({ mapping, fields: state.fields, products: wanted, ctx, known, takenHandles: store.handles, overrides: store.overrides });

  let next: CopyState = {
    ...state,
    offset: state.offset + chunk.length,
    waiting: null,
    counts: { ...state.counts, skipped: state.counts.skipped + skipped.length, unchanged: state.counts.unchanged + same.length },
  };
  next = withProblems(next, [...matchProblems, ...result.problems]);
  if (result.batches.length === 0) return next;
  const storage = storageOf(deps.data ?? {});
  if (!storage) return { ...state, waiting: "storage" };
  const folder = `${storeId}/${randomUUID()}`;
  const files = filesOf(result.batches, known, (i) => `${folder}/inriver-${state.offset}-${i}.csv`, hashes);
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
    // The hash is kept only where the import saved the product: one it refused is read again by the next sync.
    await db().execute(sql`
      insert into commerce.pim_links (store_id, entity_id, product_id, content_hash)
      select ${storeId}::uuid, ${entityId}, p.id, case when p.id is null then null else ${file.hashes[entityId] ?? null} end
        from (select (select id from commerce.products where store_id = ${storeId}::uuid and handle = ${handle}) as id) p
      on conflict (store_id, entity_id) do update set
        product_id = coalesce(excluded.product_id, pim_links.product_id),
        content_hash = coalesce(excluded.content_hash, pim_links.content_hash), gone_at = null, last_seen_at = now()
    `);
  }
}

/**
 * At a copy's end: the store's products no longer in the channel marked gone (kept as they are; the owner chooses what happens to them),
 * and those back in it not gone. Linked products the store deleted are left alone.
 */
async function markGone(storeId: string, ids: readonly number[]): Promise<void> {
  const present = ids.map(String);
  await db().execute(sql`
    update commerce.pim_links set gone_at = now()
     where store_id = ${storeId}::uuid and product_id is not null and gone_at is null and not (entity_id = any(${pgTextArray(present)}::text[]))
  `);
  await db().execute(sql`
    update commerce.pim_links set gone_at = null where store_id = ${storeId}::uuid and gone_at is not null and entity_id = any(${pgTextArray(present)}::text[])
  `);
}

/** How many of the store's products came from inRiver and are no longer in its channel. */
export async function inriverGone(storeId: string): Promise<number> {
  const row = await typedRow(
    z.object({ n: col.int }),
    sql`select count(*)::int as n from commerce.pim_links l join commerce.products p on p.id = l.product_id
         where l.store_id = ${storeId}::uuid and l.gone_at is not null and p.status <> 'archived'`,
  );
  return row?.n ?? 0;
}

/** Whether the store has a product import open (`data_jobs_one_active_import_idx` allows one). */
async function importOpen(storeId: string): Promise<boolean> {
  const row = await typedRow(
    z.object({ one: col.int }),
    sql`select 1 as one from commerce.data_jobs where store_id = ${storeId}::uuid and kind = 'product_import'
         and status in ('uploaded', 'checking', 'checked', 'queued', 'running') limit 1`,
  );
  return row !== null;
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
      // Nothing in the file could be applied (every product had a problem): the job is closed, so the store's next import is not held
      // by it, and its problems stay the import's to show.
      await cancelJob(member, job.id, data);
      const outcomes = await outcomesOf(job.id);
      return { state: { ...state, current: null, counts: { ...state.counts, failed: state.counts.failed + (outcomes.failed ?? 0) + (outcomes.checked ?? 0) }, jobs: [...state.jobs, { jobId: job.id, mode: current.mode, outcome: "failed" }] }, goOn: true };
    }
    case "checking":
    case "queued":
    case "running":
      await tickJob(member, job.id, data);
      return { state, goOn: true };
    case "done": {
      // An archive's file names products already linked: their links stay as they are (still gone from the channel).
      if (state.kind !== "archive") await linkFile(member.store.id, current);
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
          // Another product import is open (the owner's own file): wait for it, before registering, as a refused file is deleted.
          if (await importOpen(storeId)) {
            state = { ...state, waiting: "busy" };
            break;
          }
          const registered = await registerImport(member, { path: file.path, name: "inriver.csv" }, deps.data ?? {});
          if (!registered.ok) {
            log("warn", "inriver.file_refused", { storeId, problems: registered.problems.length });
            state = withProblems({ ...state, pending: rest, counts: { ...state.counts, failed: state.counts.failed + Object.keys(file.entities).length } }, [{ code: "file.refused" }]);
            continue;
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
        if (state.kind !== "archive") await markGone(storeId, state.ids);
        state = { ...state, status: "done", finishedAt: now().toISOString(), waiting: null };
        // A sync that changed nothing is not an event worth a line in the audit log.
        const changed = state.counts.created + state.counts.updated + state.counts.failed > 0;
        if (state.kind !== "sync" || changed) await audit(member.account.id, storeId, `integration.inriver_${state.kind === "first" ? "copy" : state.kind}_done`, { ...state.counts, problems: state.problemCount });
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

/** How long one dispatcher run spends on syncs, and how many stores it takes. */
const SYNC_BUDGET_MS = 60_000;
const SYNC_STORES = 10;

export type SyncRun = { stores: number; started: number; advanced: number; paused: number };

/**
 * The scheduled sync (D925 step 5, `docs/pim-inriver.md` 5.2), in the five-minute dispatcher: each mapped store whose copy has ended at
 * least `SYNC_EVERY_MINUTES` ago gets a sync started, and a sync under way is moved on, within the run's budget. It runs as the owner who
 * connected inRiver, checked again each time (`passMembership()`): an account that is no longer an owner pauses the connection. A store's
 * first copy is the owner's own press; nothing here starts one.
 */
export async function syncDueInriver(options: { deps?: CopyDeps; budgetMs?: number; storeIds?: readonly string[] } = {}): Promise<SyncRun> {
  const report = jobReport();
  const run: SyncRun = { stores: 0, started: 0, advanced: 0, paused: 0 };
  const deps = options.deps ?? {};
  const now = deps.now ?? (() => new Date());
  const deadline = Date.now() + (options.budgetMs ?? SYNC_BUDGET_MS);
  let rows: { store_id: string; slug: string; connected_by: string | null; copy: unknown }[];
  try {
    rows = await typedRows(
      z.object({ store_id: col.uuid, slug: col.text, connected_by: z.uuid().nullable(), copy: z.unknown() }),
      sql`select c.store_id, s.slug, c.connected_by, c.copy from commerce.pim_connections c join commerce.stores s on s.id = c.store_id
           where c.state = 'mapped' and c.copy is not null and s.status = 'active'
           order by c.updated_at limit ${SYNC_STORES * 3}`,
    );
  } catch (error) {
    report(error, "run");
    return run;
  }
  const due = rows.filter((r) => (!options.storeIds || options.storeIds.includes(r.store_id)) && syncDue(stateOf(r.copy), now())).slice(0, SYNC_STORES);
  for (const row of due) {
    if (Date.now() > deadline) break;
    run.stores += 1;
    try {
      const member = row.connected_by ? await passMembership(row.slug, row.connected_by) : null;
      if (!member || !memberCan(member, OWNER)) {
        await db().execute(sql`update commerce.pim_connections set state = 'paused', problem = 'owner_gone', updated_at = now() where store_id = ${row.store_id}::uuid`);
        run.paused += 1;
        continue;
      }
      if (stateOf(row.copy)?.status !== "reading") {
        const started = await startInriverCopy(member, deps, "sync");
        // A refused key pauses the connection where it was read; a channel emptied or inRiver away waits for the next run.
        if (!started.ok) continue;
        run.started += 1;
      }
      await advanceInriverCopy(member, await csvContextFor(member.store, await getEditorContext(member.store)), deps);
      run.advanced += 1;
    } catch (error) {
      report(error, "store");
      log("error", "inriver.sync_failed", { storeId: row.store_id }, error);
    }
  }
  return run;
}

// ---------------------------------------------------------------------------
// A product from inRiver, in its editor; and the products that left the channel
// ---------------------------------------------------------------------------

/** The targets a store product takes from inRiver: the mapping's rows inRiver owns, and its pictures and categories where inRiver owns those. */
export function ownedTargets(mapping: Mapping): string[] {
  // The SKU is how the import finds a variant: it is always inRiver's, never a field the store keeps its own version of.
  const rows = mapping.rows.filter((r) => r.owner === "source" && r.target.kind !== "none" && r.target.kind !== "option" && targetId(r.target) !== "variant:sku").map((r) => targetId(r.target));
  return [...new Set([...rows, ...(mapping.pictures === "source" ? ["pictures"] : []), ...(mapping.categories === "source" ? ["categories"] : [])])];
}

export type InriverProduct = { gone: boolean; owned: string[]; kept: string[] };

/** What a store product takes from inRiver, and which of those the store keeps its own version of; null for a product not from inRiver. */
export async function inriverProduct(storeId: string, productId: string): Promise<InriverProduct | null> {
  const link = await typedRow(
    z.object({ gone_at: col.timestampOrNull, overrides: z.array(z.string()) }),
    sql`select gone_at, overrides from commerce.pim_links where store_id = ${storeId}::uuid and product_id = ${productId}::uuid`,
  );
  const connection = link ? await getInriverConnection(storeId) : null;
  if (!link || !connection?.mapping) return null;
  const owned = ownedTargets(connection.mapping);
  return { gone: link.gone_at !== null, owned, kept: link.overrides.filter((t) => owned.includes(t)) };
}

/**
 * *Keep my version* for one field of one product, or give it back to inRiver: kept, a sync leaves the field as the store has it; given back,
 * the next sync reads it from inRiver again (the hash includes what is kept). Anyone who may change products may choose; it is audited.
 */
export async function keepInriverField(member: Membership, productId: string, target: string, keep: boolean): Promise<boolean> {
  if (!memberCan(member, "products:write")) return false;
  const info = await inriverProduct(member.store.id, productId);
  if (!info || !info.owned.includes(target)) return false;
  const kept = keep ? [...new Set([...info.kept, target])] : info.kept.filter((t) => t !== target);
  await db().execute(sql`
    update commerce.pim_links set overrides = ${JSON.stringify(kept.sort())}::jsonb where store_id = ${member.store.id}::uuid and product_id = ${productId}::uuid
  `);
  await audit(member.account.id, member.store.id, "integration.inriver_field_kept", { productId, target, keep }, { target: { type: "product", id: productId } });
  return true;
}

/**
 * *Archive them*: the store's products that left the inRiver channel archived through the product import (one file, in update mode, only
 * their status), as a copy of its own kind; they stay linked, and one that comes back to the channel is updated as before (restoring it is
 * the owner's). The owner's.
 */
export async function archiveGoneInriver(member: Membership, deps: CopyDeps = {}): Promise<{ ok: true; products: number } | { ok: false; problem: StartProblem | "storage" }> {
  if (!memberCan(member, OWNER)) return { ok: false, problem: "not_owner" };
  const storeId = member.store.id;
  if (copyRunning(await inriverCopy(storeId))) return { ok: false, problem: "running" };
  const gone = await typedRows(
    z.object({ entity_id: col.text, handle: col.text }),
    sql`select l.entity_id, p.handle from commerce.pim_links l join commerce.products p on p.id = l.product_id
         where l.store_id = ${storeId}::uuid and l.gone_at is not null and p.status <> 'archived' order by p.handle`,
  );
  if (gone.length === 0) return { ok: false, problem: "nothing" };
  const storage = storageOf(deps.data ?? {});
  if (!storage) return { ok: false, problem: "storage" };
  const batch = {
    mode: "update" as const,
    columns: new Set(["handle", "status", "sku"]),
    rows: gone.map((g, i) => ({ row: i + 2, v: { handle: g.handle, status: "archived" } })),
    products: gone.map((g) => g.entity_id),
    handles: Object.fromEntries(gone.map((g) => [g.entity_id, g.handle])),
  };
  const [file] = filesOf([batch], new Map(), () => `${storeId}/${randomUUID()}/inriver-archive.csv`);
  if (!(await storage.upload(IMPORTS_BUCKET, file.file.path, new TextEncoder().encode(file.text), "text/csv"))) return { ok: false, problem: "storage" };
  await saveState(storeId, { ...newCopy([], [], (deps.now ?? (() => new Date()))(), "archive"), pending: [file.file] });
  await audit(member.account.id, storeId, "integration.inriver_archive_started", { products: gone.length });
  return { ok: true, products: gone.length };
}
