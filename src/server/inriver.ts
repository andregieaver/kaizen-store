import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { checkMapping, looksLikePrice, mappingFromChoices, mappingSchema, proposeMapping, targetChoices, type FieldChoice, type Mapping, type MappingProblem, type Owner, type Proposal, type SourceField, type SourceProduct } from "@/lib/field-mapping";
import { CORE_TYPES, fieldsOf, INRIVER_HOSTS, keyHint, linkLeadsTo, linksTo, localesOf, modelFits, nameOf, productOf, readHost, readPastedKey, SAMPLE_PRODUCTS, type InriverEntity, type InriverEntityType } from "@/lib/inriver";
import type { ProductCsvContext } from "@/lib/product-csv";
import { INRIVER_WORDS } from "@/lib/admin-words/inriver";
import { targetIdWords } from "@/lib/inriver-words";
import { decryptSecret, encryptSecret } from "@/lib/secret-box";

import { AiError, aiFor, completeText } from "./ai";
import { audit } from "./auth";
import { encryptionKey } from "./encryption-key";
import { entityTypes, fetchEntities, idsOfType, type InriverCredential, type InriverDeps, type InriverFailure, type InriverResult } from "./inriver-client";
import { log } from "./log";
import { col, typedRow } from "./typed-rows";

/**
 * A store's inRiver connection (D925 step 3, `docs/pim-inriver.md` 4): connect with one pasted key, choose the webshop channel, read the
 * model and a sample, propose the mapping, save it, disconnect. It writes only `commerce.pim_connections` (and the audit log); it never
 * writes a product and never writes to inRiver. The owner's alone: the page's actions check that before calling these. The key is
 * encrypted here and decrypted only by `inriverCredential()`; it never goes to a page, a log or the audit log. The server answers codes;
 * the page puts them in words.
 */

export type InriverState = "setup" | "mapped" | "paused";
export type InriverConnection = {
  host: string;
  keyHint: string;
  channelId: string | null;
  channelName: string;
  state: InriverState;
  problem: string | null;
  mapping: Mapping | null;
  connectedAt: string;
};
export type InriverChannel = { id: string; name: string };

const connectionRow = z.object({
  host: col.text,
  key_hint: col.text,
  channel_id: col.textOrNull,
  channel_name: col.text,
  state: z.enum(["setup", "mapped", "paused"]),
  problem: col.textOrNull,
  mapping: z.unknown(),
  created_at: col.timestamp,
});

/** The store's connection as the page may see it: never the key. Null when there is none. */
export async function getInriverConnection(storeId: string): Promise<InriverConnection | null> {
  const row = await typedRow(
    connectionRow,
    sql`select host, key_hint, channel_id, channel_name, state, problem, mapping, created_at
          from commerce.pim_connections where store_id = ${storeId}::uuid and source = 'inriver'`,
  );
  if (!row) return null;
  const mapping = row.mapping === null ? null : mappingSchema.safeParse(row.mapping);
  return {
    host: row.host,
    keyHint: row.key_hint,
    channelId: row.channel_id,
    channelName: row.channel_name,
    state: row.state,
    problem: row.problem,
    mapping: mapping?.success ? mapping.data : null,
    connectedAt: row.created_at,
  };
}

/** The kept key, decrypted, for a call to inRiver. Null without a connection or the settings key. Never to a page. */
export async function inriverCredential(storeId: string): Promise<InriverCredential | null> {
  const row = await typedRow(
    z.object({ host: col.text, api_key_encrypted: col.text }),
    sql`select host, api_key_encrypted from commerce.pim_connections where store_id = ${storeId}::uuid and source = 'inriver'`,
  );
  const key = encryptionKey();
  if (!row || !key) return null;
  try {
    return { host: row.host, key: decryptSecret(row.api_key_encrypted, key) };
  } catch (error) {
    log("error", "inriver.key_unreadable", { storeId }, error);
    return null;
  }
}

/** A refused key pauses the connection with the failure's key; anything else is said where it happened and changes nothing kept. */
async function keepFailure(storeId: string, failure: InriverFailure): Promise<void> {
  log("warn", "inriver.call_failed", { storeId, key: failure.key, status: failure.status });
  if (failure.class !== "auth") return;
  await db().execute(sql`update commerce.pim_connections set state = 'paused', problem = ${failure.key}, updated_at = now() where store_id = ${storeId}::uuid`);
}

// ---------------------------------------------------------------------------
// Connect
// ---------------------------------------------------------------------------

export type ConnectProblem = "not_a_key" | "not_a_host" | "no_key" | "refused" | "unreachable" | "model_unexpected";
export type ConnectResult = { ok: true; channels: InriverChannel[] } | { ok: false; problem: ConnectProblem; failureKey?: string };

/**
 * Connects the store with a pasted key: tries inRiver's hosts (or the one given under Customise) until one takes the key, checks the model
 * has Products and Items, and keeps the key encrypted. The same host keeps the chosen channel and the mapping (a key replaced); another
 * starts over. Answers the channels to choose among.
 */
export async function connectInriver(accountId: string, storeId: string, pasted: { key: string; host?: string }, deps: InriverDeps = {}): Promise<ConnectResult> {
  const read = readPastedKey(pasted.key);
  if (!read.ok) return { ok: false, problem: "not_a_key" };
  let hosts: readonly string[] = INRIVER_HOSTS;
  if (pasted.host && pasted.host.trim() !== "") {
    const host = readHost(pasted.host);
    if (!host) return { ok: false, problem: "not_a_host" };
    hosts = [host];
  }
  const secretKey = encryptionKey();
  if (!secretKey) return { ok: false, problem: "no_key" };

  let found: { cred: InriverCredential; types: InriverEntityType[] } | null = null;
  let last: InriverFailure | null = null;
  for (const host of hosts) {
    const cred = { host, key: read.key };
    const answer = await entityTypes(cred, deps);
    if (answer.ok) {
      found = { cred, types: answer.value };
      break;
    }
    last = answer.failure;
  }
  if (!found) {
    log("warn", "inriver.connect_failed", { storeId, key: last?.key ?? null });
    const problem: ConnectProblem = last?.class === "auth" ? "refused" : last?.class === "drift" ? "model_unexpected" : "unreachable";
    return { ok: false, problem, failureKey: last?.key };
  }
  if (!modelFits(found.types)) return { ok: false, problem: "model_unexpected" };

  const before = await getInriverConnection(storeId);
  const sameHost = before !== null && before.host === found.cred.host;
  await db().execute(sql`
    insert into commerce.pim_connections (store_id, source, host, api_key_encrypted, key_hint, connected_by)
    values (${storeId}::uuid, 'inriver', ${found.cred.host}, ${encryptSecret(found.cred.key, secretKey)}, ${keyHint(found.cred.key)}, ${accountId}::uuid)
    on conflict (store_id) do update set
      source = excluded.source, host = excluded.host, api_key_encrypted = excluded.api_key_encrypted, key_hint = excluded.key_hint,
      channel_id = case when ${sameHost} then pim_connections.channel_id else null end,
      channel_name = case when ${sameHost} then pim_connections.channel_name else '' end,
      mapping = case when ${sameHost} then pim_connections.mapping else null end,
      state = case when ${sameHost} and pim_connections.state <> 'setup' and pim_connections.mapping is not null then 'mapped' else 'setup' end,
      problem = null, connected_by = excluded.connected_by, updated_at = now()
  `);
  await audit(accountId, storeId, before ? "integration.inriver_key_replaced" : "integration.inriver_connected", { host: found.cred.host, sameHost });
  const channels = await channelsWith(found.cred, found.types, deps);
  return { ok: true, channels: channels.ok ? channels.value : [] };
}

/** Disconnects: the key and the mapping go; products already brought stay as they are. */
export async function disconnectInriver(accountId: string, storeId: string): Promise<boolean> {
  const gone = await typedRow(z.object({ host: col.text }), sql`delete from commerce.pim_connections where store_id = ${storeId}::uuid and source = 'inriver' returning host`);
  if (gone) await audit(accountId, storeId, "integration.inriver_disconnected", { host: gone.host });
  return gone !== null;
}

// ---------------------------------------------------------------------------
// Channels
// ---------------------------------------------------------------------------

async function channelsWith(cred: InriverCredential, types: readonly InriverEntityType[], deps: InriverDeps): Promise<InriverResult<InriverChannel[]>> {
  if (!types.some((t) => t.id === CORE_TYPES.channel)) return { ok: true, value: [] };
  const ids = await idsOfType(cred, CORE_TYPES.channel, deps);
  if (!ids.ok) return ids;
  const entities = await fetchEntities(cred, ids.value.slice(0, 200), [], deps);
  if (!entities.ok) return entities;
  return { ok: true, value: entities.value.map((e) => ({ id: String(e.entityId), name: nameOf(e) })).sort((a, b) => a.name.localeCompare(b.name)) };
}

/** The channels of the store's inRiver, to choose the webshop's among. */
export async function listInriverChannels(storeId: string, deps: InriverDeps = {}): Promise<InriverResult<InriverChannel[]>> {
  const cred = await inriverCredential(storeId);
  if (!cred) return { ok: false, failure: { class: "auth", key: "no_connection", status: null } };
  const types = await entityTypes(cred, deps);
  if (!types.ok) {
    await keepFailure(storeId, types.failure);
    return types;
  }
  return channelsWith(cred, types.value, deps);
}

export type ChooseProblem = "no_connection" | "unknown_channel" | "unreachable";

/** Chooses the webshop channel (or none: all products). A changed channel keeps the mapping: fields are the model's, not the channel's. */
export async function chooseInriverChannel(accountId: string, storeId: string, channelId: string | null, deps: InriverDeps = {}): Promise<{ ok: true } | { ok: false; problem: ChooseProblem }> {
  let name = "";
  if (channelId !== null) {
    const channels = await listInriverChannels(storeId, deps);
    if (!channels.ok) return { ok: false, problem: channels.failure.key === "no_connection" ? "no_connection" : "unreachable" };
    const channel = channels.value.find((c) => c.id === channelId);
    if (!channel) return { ok: false, problem: "unknown_channel" };
    name = channel.name;
  }
  const updated = await typedRow(
    z.object({ id: col.uuid }),
    sql`update commerce.pim_connections set channel_id = ${channelId}, channel_name = ${name}, updated_at = now()
         where store_id = ${storeId}::uuid and source = 'inriver' returning id`,
  );
  if (!updated) return { ok: false, problem: "no_connection" };
  await audit(accountId, storeId, "integration.inriver_channel_chosen", { channelId });
  return { ok: true };
}

/** The most nodes a channel's tree is walked through, and how deep. */
const WALK_NODES = 2000;
const WALK_DEPTH = 8;

/**
 * A channel's Products with the node paths they sit under, level by level through its ChannelNodes (each level one batched fetch). Stops
 * at `limit` Products or the walk's bounds (`truncated`); a node seen before is not walked again.
 */
export async function walkChannel(cred: InriverCredential, types: readonly InriverEntityType[], channelId: number, limit: number, deps: InriverDeps = {}): Promise<InriverResult<{ products: Map<number, string[][]>; truncated: boolean }>> {
  const linkTypes = [...new Set([CORE_TYPES.channel, CORE_TYPES.node].flatMap((t) => [...linksTo(types, t, "node"), ...linksTo(types, t, "product")]))];
  const products = new Map<number, string[][]>();
  const seen = new Set<number>([channelId]);
  let level: { id: number; path: string[] }[] = [{ id: channelId, path: [] }];
  let nodes = 0;
  for (let depth = 0; depth < WALK_DEPTH && level.length > 0; depth += 1) {
    const fetched = await fetchEntities(cred, level.map((l) => l.id), linkTypes, deps);
    if (!fetched.ok) return fetched;
    const pathOf = new Map(level.map((l) => [l.id, l.path]));
    const next: { id: number; path: string[] }[] = [];
    for (const e of fetched.value) {
      const path = pathOf.get(e.entityId) ?? [];
      for (const o of e.outbound ?? []) {
        const kind = o.linkTypeId ? linkLeadsTo(o.linkTypeId) : null;
        if (kind === "product") {
          const paths = products.get(o.entityId) ?? [];
          if (path.length > 0) paths.push(path);
          products.set(o.entityId, paths);
          if (products.size >= limit) return { ok: true, value: { products, truncated: true } };
        } else if (kind === "node" && !seen.has(o.entityId)) {
          seen.add(o.entityId);
          nodes += 1;
          if (nodes > WALK_NODES) return { ok: true, value: { products, truncated: true } };
          next.push({ id: o.entityId, path: [...path, nameOf(o)] });
        }
      }
    }
    level = next;
  }
  return { ok: true, value: { products, truncated: level.length > 0 } };
}

// ---------------------------------------------------------------------------
// The sample and the proposal
// ---------------------------------------------------------------------------

export type InriverSample = { fields: SourceField[]; products: SourceProduct[]; sourceLocales: string[]; productCount: number; countIsAtLeast: boolean };

/** The model's fields and a sample of the channel's (or all) Products with their Items and pictures, read now. */
export async function readInriverSample(storeId: string, deps: InriverDeps = {}): Promise<InriverResult<InriverSample>> {
  const cred = await inriverCredential(storeId);
  const connection = await getInriverConnection(storeId);
  if (!cred || !connection) return { ok: false, failure: { class: "auth", key: "no_connection", status: null } };
  const types = await entityTypes(cred, deps);
  if (!types.ok) {
    await keepFailure(storeId, types.failure);
    return types;
  }
  let ids: number[];
  let paths = new Map<number, string[][]>();
  let countIsAtLeast = false;
  if (connection.channelId) {
    const walked = await walkChannel(cred, types.value, Number(connection.channelId), 5000, deps);
    if (!walked.ok) return walked;
    paths = walked.value.products;
    ids = [...paths.keys()];
    countIsAtLeast = walked.value.truncated;
  } else {
    const all = await idsOfType(cred, CORE_TYPES.product, deps);
    if (!all.ok) return all;
    ids = all.value;
  }
  const linkTypes = [...linksTo(types.value, CORE_TYPES.product, "item"), ...linksTo(types.value, CORE_TYPES.product, "resource")];
  const fetched = await fetchEntities(cred, ids.slice(0, SAMPLE_PRODUCTS), linkTypes, deps);
  if (!fetched.ok) return fetched;
  const sample: InriverEntity[] = fetched.value;
  return {
    ok: true,
    value: {
      fields: fieldsOf(types.value, sample),
      products: sample.map((e) => productOf(e, paths.get(e.entityId) ?? [])),
      sourceLocales: localesOf(sample),
      productCount: ids.length,
      countIsAtLeast,
    },
  };
}

export type ProposalResult = {
  sample: InriverSample;
  /** The kept mapping when there is one, else the proposal. */
  mapping: Mapping;
  /** Set when the mapping shown is a new proposal (not yet saved). */
  proposal: Proposal | null;
  problems: MappingProblem[];
};

/**
 * The mapping to show: the kept one checked against the model as it is now, or a new one proposed by code from the sample. `ctx` is the
 * product file's context of the store (`csvContextFor()`), which the page has.
 */
export async function proposeInriverMapping(storeId: string, ctx: ProductCsvContext, deps: InriverDeps = {}, accountId: string | null = null): Promise<InriverResult<ProposalResult>> {
  const sample = await readInriverSample(storeId, deps);
  if (!sample.ok) return sample;
  const connection = await getInriverConnection(storeId);
  if (!connection) return { ok: false, failure: { class: "auth", key: "no_connection", status: null } };
  const fields = sample.value.fields;
  if (connection.mapping) {
    return { ok: true, value: { sample: sample.value, mapping: connection.mapping, proposal: proposalOf(connection.mapping, fields), problems: checkMapping(connection.mapping, fields, ctx) } };
  }
  const proposed = proposeMapping({ fields, ctx, sourceLocales: sample.value.sourceLocales, samples: sample.value.products });
  // What code could not place goes to the model's closed question once; the proposal is then kept as a draft (state `setup`), so the
  // page shows it again without asking the model again, and nothing is copied until the owner presses Looks right.
  const placed = proposed.proposal.left.length > 0 ? await placeWithModel(storeId, accountId, proposed.mapping, proposed.proposal.left, sample.value, ctx) : proposed.mapping;
  await db().execute(sql`
    update commerce.pim_connections set mapping = ${JSON.stringify(placed)}::jsonb, updated_at = now()
     where store_id = ${storeId}::uuid and source = 'inriver' and mapping is null and state = 'setup'
  `);
  return { ok: true, value: { sample: sample.value, mapping: placed, proposal: proposalOf(placed, fields), problems: checkMapping(placed, fields, ctx) } };
}

/** What a mapping leaves: the fields with no place (prices apart, which the store keeps), and how each placed one was placed. */
function proposalOf(mapping: Mapping, fields: readonly SourceField[]): Proposal {
  const placed = new Set(mapping.rows.flatMap((r) => (typeof r.source === "string" ? [r.source] : r.source)));
  const open = fields.filter((f) => !placed.has(f.id));
  return {
    rows: [...mapping.rows],
    how: Object.fromEntries(mapping.rows.filter((r) => r.placedBy === "model" && typeof r.source === "string").map((r) => [r.source as string, "model" as const])),
    left: open.filter((f) => !looksLikePrice(f)).map((f) => f.id),
    prices: open.filter(looksLikePrice).map((f) => f.id),
  };
}

/**
 * The model's closed question (`src/lib/field-mapping-ai.ts`) for the fields code left, through the store's AI (`aiFor()`: its own provider,
 * else the platform's within the plan's limit). With no AI, a refusal or an answer outside the list, the mapping stays as code made it.
 */
async function placeWithModel(storeId: string, accountId: string | null, mapping: Mapping, left: readonly string[], sample: InriverSample, ctx: ProductCsvContext): Promise<Mapping> {
  // Loaded only when a proposal leaves fields. The AI module is imported statically: a dynamic import of it keeps its export names whole in
  // every chunk that calls the AI (main red, 1 December).
  const { MAPPING_OPTIONS, askedFields, mappingMessages, placeAnswers, readMappingReply } = await import("@/lib/field-mapping-ai");
  const connection = await aiFor(storeId, { feature: "pim_mapping", accountId });
  if (!connection?.textModel) return mapping;
  const asked = askedFields(sample.fields, sample.products, left.filter((id) => !looksLikePrice(sample.fields.find((f) => f.id === id)!)));
  if (asked.length === 0) return mapping;
  const places = targetChoices(ctx)
    .filter((id) => id !== "new_field")
    .map((id) => ({ id, words: targetIdWords(INRIVER_WORDS.en, id) }));
  try {
    const reply = await completeText(connection, mappingMessages(asked, places), MAPPING_OPTIONS);
    return placeAnswers(mapping, readMappingReply(reply.text, asked, places), sample.fields, ctx).mapping;
  } catch (error) {
    if (!(error instanceof AiError)) throw error;
    log("warn", "inriver.model_refused", { storeId, status: error.status ?? null });
    return mapping;
  }
}

export type SaveProblem = "no_connection" | "not_a_mapping" | "mapping_problems" | "unreachable";

/** Saves the mapping the owner saw, after checking it against the model as it is now. A mapping with a problem is never kept. */
export async function saveInriverMapping(accountId: string, storeId: string, raw: unknown, ctx: ProductCsvContext, deps: InriverDeps = {}): Promise<SaveResult> {
  const parsed = mappingSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, problem: "not_a_mapping" };
  const sample = await readInriverSample(storeId, deps);
  if (!sample.ok) return { ok: false, problem: sample.failure.key === "no_connection" ? "no_connection" : "unreachable" };
  return keepMapping(accountId, storeId, parsed.data, sample.value.fields, ctx);
}

type SaveResult = { ok: true } | { ok: false; problem: SaveProblem; problems?: MappingProblem[] };

/** A mapping kept once `checkMapping()` passes against the model's fields as read now; audited by its rows' count. */
async function keepMapping(accountId: string, storeId: string, mapping: Mapping, fields: readonly SourceField[], ctx: ProductCsvContext): Promise<SaveResult> {
  const problems = checkMapping(mapping, fields, ctx);
  if (problems.length > 0) return { ok: false, problem: "mapping_problems", problems };
  const updated = await typedRow(
    z.object({ id: col.uuid }),
    sql`update commerce.pim_connections set mapping = ${JSON.stringify(mapping)}::jsonb, state = 'mapped', problem = null, updated_at = now()
         where store_id = ${storeId}::uuid and source = 'inriver' returning id`,
  );
  if (!updated) return { ok: false, problem: "no_connection" };
  await audit(accountId, storeId, "integration.inriver_mapping_saved", { rows: mapping.rows.length });
  return { ok: true };
}

/**
 * Lisa's *Every field* (D925): each inRiver field's target and owner as chosen on the screen, pictures and categories by their owner or not
 * read, made into a mapping (`mappingFromChoices()`, the conversions following each choice) against the model as read now, and kept only
 * when it passes the same check as *Looks right*. A changed mapping changes every product's hash, so the next sync reads them all again.
 */
export async function saveInriverChoices(
  accountId: string,
  storeId: string,
  input: { choices: Readonly<Record<string, FieldChoice>>; pictures: Owner | "off"; categories: Owner | "off" },
  ctx: ProductCsvContext,
  deps: InriverDeps = {},
): Promise<SaveResult> {
  const connection = await getInriverConnection(storeId);
  if (!connection) return { ok: false, problem: "no_connection" };
  const sample = await readInriverSample(storeId, deps);
  if (!sample.ok) return { ok: false, problem: sample.failure.key === "no_connection" ? "no_connection" : "unreachable" };
  const base: Mapping = connection.mapping ?? { version: 1, rows: [], locales: {}, pictures: "source", categories: "source" };
  const mapping = mappingFromChoices({ fields: sample.value.fields, choices: input.choices, pictures: input.pictures, categories: input.categories, base, ctx });
  return keepMapping(accountId, storeId, mapping, sample.value.fields, ctx);
}
