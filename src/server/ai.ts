import "server-only";

import { sql } from "drizzle-orm";
import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";

import { db, readDb } from "@/db/client";
import {
  apiBaseUrl,
  checkBaseUrl,
  embeddingSpace,
  isGptImage,
  keyHint,
  pictureEditModel,
  providerInfo,
  AI_KEY_SLOTS,
  AI_WORKS,
  type AiKeySlot,
  type AiProviderId,
  type AiWork,
  type ImageQuality,
} from "@/lib/ai-provider";
import { aiProviderInput, readRoutes, type StoredRoute } from "@/lib/ai-provider-schema";
import { AI_WORK_OF, estimateTokens, readTokens, type AiKind, type AiFeature, type UsageAmounts } from "@/lib/ai-usage";
import { cosineSimilarity } from "@/lib/vectors";
import { toolData } from "@/lib/prompt-safety";
import { decryptSecret, encryptSecret } from "@/lib/secret-box";
import { pgTextArray } from "./pg-arrays";

import { limitFor, usageNow } from "./limits";
import { recordUsage, type UsageContext } from "./ai-usage";
import { audit } from "./auth";
import { encryptionKey } from "./encryption-key";
import { refreshTag } from "./refresh";
import { log } from "./log";
import { owned } from "./owned";
import { col, typedRow } from "./typed-rows";

type Row = Record<string, unknown>;

/**
 * AI providers (D73): which provider and models Kaizen uses, and a small
 * client for their OpenAI-compatible API. Kaizen's row (`store_id` null) is
 * the default; a store's own row replaces it while on. Nothing else in
 * Kaizen names a provider or model: features call `aiFor(storeId)` and
 * pass the connection on, and must work without AI when it gives none or a
 * call fails.
 */

/** A provider's settings as the admin shows them: never the key. */
export type AiSettings = {
  storeId: string | null;
  provider: AiProviderId;
  baseUrl: string | null;
  apiKeyHint: string;
  embeddingModel: string | null;
  textModel: string | null;
  /** The model that looks at pictures (D163), at this provider with this key; null uses the text model. */
  visionModel: string | null;
  /** The chat agent's voice (D81): speech to text, text to speech and its voice; any unset turns voice off. */
  transcriptionModel: string | null;
  speechModel: string | null;
  speechVoice: string | null;
  /** Pictures (D92): the model, and another provider's (with its own key) or null for this one's. */
  imageModel: string | null;
  imageProvider: AiProviderId | null;
  imageBaseUrl: string | null;
  imageApiKeyHint: string | null;
  imageQuality: ImageQuality | null;
  /** The model that edits pictures (D349), at the picture provider; null: editing is unavailable. */
  imageEditModel: string | null;
  /** Live voice (D105): the full-duplex model and its voice, and another provider's (with its own key) or null for this one's. */
  liveModel: string | null;
  liveVoice: string | null;
  liveProvider: AiProviderId | null;
  liveBaseUrl: string | null;
  liveApiKeyHint: string | null;
  minSimilarity: number;
  embeddingEuOnly: boolean;
  textEuOnly: boolean;
  zeroDataRetention: boolean;
  /** Gateway only: text models tried in order when the text model fails (`docs/100-day-challenge.md` F1). */
  fallbackModels: string[];
  /** Search by meaning from another provider (D959), with its key's hint (null: the main key); null: the main provider. */
  searchProvider: AiProviderId | null;
  searchApiKeyHint: string | null;
  /** The voice (speech to text, text to speech) from another provider (D959), likewise. */
  voiceProvider: AiProviderId | null;
  voiceApiKeyHint: string | null;
  /** Each type of text work's own model, from another provider where one is named (D959); a type not here uses the text model. */
  works: Partial<Record<AiWork, { provider: AiProviderId | null; model: string; apiKeyHint: string | null }>>;
  enabled: boolean;
  updatedAt: string;
};

/** Where a part's calls go (D959): a provider, its address and the key to send. */
export type AiRoute = { provider: AiProviderId; apiUrl: string; apiKey: string };

/** Settings with the address and key to call: server only, never sent to a browser. */
export type AiConnection = AiSettings & {
  /** Whose settings these are: the store's own, or Kaizen's. */
  source: "store" | "platform";
  apiUrl: string;
  apiKey: string;
  /** Names the vectors this connection's embedding model makes (`embeddingSpace()`). */
  space: string | null;
  /** Where pictures are made (D92): this provider's address and key, or another's; null without a picture model. */
  image: ImageConnection | null;
  /** Where live voice calls go (D105); null without a live model. */
  live: LiveConnection | null;
  /**
   * The parts that may come from a provider of their own (D959). Absent in a connection made by hand (a test's): every part then goes to
   * the provider above. `main` is the main provider, which the vision model keeps whatever type of work the text model above is for;
   * `search` and `voice` are null where their provider has no key; `workRoutes` holds each type of text work's model and where it goes,
   * and `work` the type `aiFor()` put above (null: the main text model).
   */
  main?: AiRoute & { baseUrl: string | null; textModel: string | null; fallbackModels: string[] };
  search?: AiRoute | null;
  voice?: AiRoute | null;
  workRoutes?: Partial<Record<AiWork, AiRoute & { model: string }>>;
  work?: AiWork | null;
  /** Who its calls are for, so each is recorded as usage (D106); set by `aiFor()`, none for tests' own connections. */
  usage?: UsageContext;
};

/** A live voice model and where to reach it. */
export type LiveConnection = { provider: AiProviderId; apiUrl: string; apiKey: string; model: string; voice: string | null };

/** A picture model and where to reach it. */
export type ImageConnection = {
  provider: AiProviderId;
  apiUrl: string;
  apiKey: string;
  model: string;
  quality: ImageQuality | null;
  /** The model that edits pictures at the same provider (D349); null: editing is unavailable. */
  editModel?: string | null;
};

function toSettings(row: Row): AiSettings {
  return {
    storeId: row.store_id ? String(row.store_id) : null,
    provider: String(row.provider) as AiProviderId,
    baseUrl: row.base_url ? String(row.base_url) : null,
    apiKeyHint: String(row.api_key_hint),
    embeddingModel: row.embedding_model ? String(row.embedding_model) : null,
    textModel: row.text_model ? String(row.text_model) : null,
    visionModel: row.vision_model ? String(row.vision_model) : null,
    transcriptionModel: row.transcription_model ? String(row.transcription_model) : null,
    speechModel: row.speech_model ? String(row.speech_model) : null,
    speechVoice: row.speech_voice ? String(row.speech_voice) : null,
    imageModel: row.image_model ? String(row.image_model) : null,
    imageProvider: row.image_provider ? (String(row.image_provider) as AiProviderId) : null,
    imageBaseUrl: row.image_base_url ? String(row.image_base_url) : null,
    imageApiKeyHint: row.image_api_key_hint ? String(row.image_api_key_hint) : null,
    imageQuality: row.image_quality ? (String(row.image_quality) as ImageQuality) : null,
    imageEditModel: row.image_edit_model ? String(row.image_edit_model) : null,
    liveModel: row.live_model ? String(row.live_model) : null,
    liveVoice: row.live_voice ? String(row.live_voice) : null,
    liveProvider: row.live_provider ? (String(row.live_provider) as AiProviderId) : null,
    liveBaseUrl: row.live_base_url ? String(row.live_base_url) : null,
    liveApiKeyHint: row.live_api_key_hint ? String(row.live_api_key_hint) : null,
    minSimilarity: Number(row.min_similarity),
    embeddingEuOnly: Boolean(row.embedding_eu_only),
    textEuOnly: Boolean(row.text_eu_only),
    zeroDataRetention: Boolean(row.zero_data_retention),
    fallbackModels: Array.isArray(row.fallback_models) ? (row.fallback_models as unknown[]).map(String) : [],
    ...routeSettings(readRoutes(row.routes)),
    enabled: Boolean(row.enabled),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  };
}

/** The routes column as the admin shows it (D959): providers, models and keys' hints, never a key. */
function routeSettings(routes: ReturnType<typeof readRoutes>): Pick<AiSettings, "searchProvider" | "searchApiKeyHint" | "voiceProvider" | "voiceApiKeyHint" | "works"> {
  const works: AiSettings["works"] = {};
  for (const work of AI_WORKS) {
    const route = routes[work];
    if (route?.model) works[work] = { provider: route.provider, model: route.model, apiKeyHint: route.hint };
  }
  return {
    searchProvider: routes.search?.provider ?? null,
    searchApiKeyHint: routes.search?.provider ? routes.search.hint : null,
    voiceProvider: routes.voice?.provider ?? null,
    voiceApiKeyHint: routes.voice?.provider ? routes.voice.hint : null,
    works,
  };
}

/**
 * Where each part goes (D959), as `keySources()` shows it: the main provider and key where the part names no provider; its own saved
 * key for the provider it names; the main key where that is the main provider; else the key another part keeps for that provider, the
 * first in `AI_KEY_SLOTS`. Null where no key is kept for it or one cannot be read: the part is then off.
 */
function partRoutes(row: Row, main: AiRoute & Endpoint, key: Buffer) {
  const kept = savedKeys(row);
  return (slot: AiKeySlot, at: Endpoint | null): AiRoute | null => {
    if (!at) return main;
    const mine = kept.find((saved) => saved.slot === slot && sameAt(saved, at));
    if (!mine && sameAt(at, main)) return main;
    const held = mine ?? kept.find((saved) => sameAt(saved, at));
    const apiUrl = held ? apiBaseUrl(at.provider, at.baseUrl) : null;
    if (!held || !apiUrl) return null;
    try {
      return { provider: at.provider, apiUrl, apiKey: decryptSecret(held.encrypted, key) };
    } catch {
      return null;
    }
  };
}

/** Where a route goes: the provider it names (never an address of its own), or none for the main one. */
const routeAt = (route: StoredRoute | undefined): Endpoint | null => (route?.provider ? { provider: route.provider, baseUrl: null } : null);

/** Kaizen's settings (null) or a store's own, as saved; null when none. */
export async function getAiSettings(storeId: string | null): Promise<AiSettings | null> {
  const [row] = await db().execute<Row>(sql`select * from commerce.ai_providers where ${owned(storeId)}`);
  return row ? toSettings(row) : null;
}

function toConnection(row: Row, source: AiConnection["source"]): AiConnection | null {
  const settings = toSettings(row);
  const key = encryptionKey();
  const apiUrl = apiBaseUrl(settings.provider, settings.baseUrl);
  if (!key || !apiUrl) return null;
  let apiKey: string;
  try {
    apiKey = decryptSecret(String(row.api_key_encrypted), key);
  } catch {
    return null;
  }
  const routes = readRoutes(row.routes);
  const main: AiRoute = { provider: settings.provider, apiUrl, apiKey };
  const reach = partRoutes(row, { ...main, baseUrl: settings.baseUrl }, key);
  // Search by meaning (D959): its vectors are named by the provider that makes them, so a new provider re-embeds as a new model does.
  const search = settings.embeddingModel ? reach("search", routeAt(routes.search)) : null;
  const space = search && settings.embeddingModel ? embeddingSpace(search.provider, settings.baseUrl, settings.embeddingModel) : null;
  const workRoutes: NonNullable<AiConnection["workRoutes"]> = {};
  for (const work of AI_WORKS) {
    const route = routes[work];
    const reached = route?.model ? reach(work, routeAt(route)) : null;
    if (reached && route?.model) workRoutes[work] = { ...reached, model: route.model };
  }
  const image = settings.imageModel ? reach("image", settings.imageProvider ? { provider: settings.imageProvider, baseUrl: settings.imageBaseUrl } : null) : null;
  const live = settings.liveModel ? reach("live", settings.liveProvider ? { provider: settings.liveProvider, baseUrl: settings.liveBaseUrl } : null) : null;
  return {
    ...settings,
    source,
    apiUrl,
    apiKey,
    space,
    image: image && settings.imageModel
      ? {
          ...image,
          model: settings.imageModel,
          quality: settings.imageQuality,
          // The edit model chosen, else the picture model where it edits too (`pictureEditModel()`).
          editModel: pictureEditModel(image.provider, settings.imageModel, settings.imageEditModel),
        }
      : null,
    live: live && settings.liveModel ? { ...live, model: settings.liveModel, voice: settings.liveVoice } : null,
    main: { ...main, baseUrl: settings.baseUrl, textModel: settings.textModel, fallbackModels: settings.fallbackModels },
    search,
    voice: reach("voice", routeAt(routes.voice)),
    workRoutes,
    work: null,
  };
}

/**
 * The connection with its text model for a type of work (D959): that type's own model, and its provider and key where it names
 * another; the main text model where it has none. `aiFor()` applies the type of the feature that asked; the settings' tests apply
 * each in turn. Search, the voice, pictures and the live voice keep their own routes whatever the type.
 */
export function forWork(connection: AiConnection, work: AiWork | null): AiConnection {
  const route = work ? connection.workRoutes?.[work] : undefined;
  if (!route) return { ...connection, work: null };
  const main = connection.main;
  const sameProvider = !main || route.provider === main.provider;
  return {
    ...connection,
    provider: route.provider,
    baseUrl: sameProvider ? connection.baseUrl : null,
    apiUrl: route.apiUrl,
    apiKey: route.apiKey,
    textModel: route.model,
    // The gateway's fallbacks stand behind the main text model; another provider's model has none of them.
    fallbackModels: sameProvider ? connection.fallbackModels : [],
    work,
  };
}

/**
 * The AI a store uses: its own provider while that is on, else Kaizen's
 * while that is on; null means no AI (features fall back to what works
 * without it). With a null store, Kaizen's.
 */
export async function aiFor(storeId: string | null, tag: { feature: AiFeature; accountId?: string | null } = { feature: "other" }): Promise<AiConnection | null> {
  const rows = await readDb().execute<Row>(sql`
    select * from commerce.ai_providers
    where enabled and (store_id is null ${storeId ? sql`or store_id = ${storeId}::uuid` : sql``})
    order by store_id nulls last
  `);
  for (const row of rows) {
    const connection = toConnection(row, row.store_id ? "store" : "platform");
    if (!connection) continue;
    // A store's AI on Kaizena Flow's key stops for the month at its plan's limit (D314): no AI, as features already handle. Its own key
    // is never limited (the store pays its provider), nor is Kaizena Flow's own site.
    if (storeId && connection.source === "platform" && !(await aiRoomLeft(storeId))) return null;
    // Every call made with it is recorded for the store it was asked for (D106), whichever key pays; its text model is the one for the
    // type of work the feature does (D959).
    return { ...forWork(connection, AI_WORK_OF[tag.feature] ?? null), usage: { storeId, feature: tag.feature, accountId: tag.accountId ?? null } };
  }
  return null;
}

/**
 * The connection to use for anything that looks at a picture (D163): the same provider and key, with the vision model as its text model;
 * the text model itself when no vision model is set, and null when there is neither. Every call that sends a picture goes through this,
 * so a quick text model for searches and a model that sees pictures for pages can be different.
 */
export function seeing(connection: AiConnection | null): AiConnection | null {
  if (!connection) return null;
  const main = connection.main;
  // The vision model is the main provider's (D959), whichever type of work's text model the connection carries.
  if (connection.visionModel && main) {
    return {
      ...connection,
      provider: main.provider,
      baseUrl: main.baseUrl,
      apiUrl: main.apiUrl,
      apiKey: main.apiKey,
      fallbackModels: main.fallbackModels,
      textModel: connection.visionModel,
    };
  }
  const model = connection.visionModel ?? connection.textModel;
  return model ? { ...connection, textModel: model } : null;
}

/** Whether a store has AI left this month on Kaizena Flow's key; only read when its plan sets a limit. */
export async function aiRoomLeft(storeId: string): Promise<boolean> {
  const limit = await limitFor(storeId, "ai_cost_month_micros");
  if (limit === null) return true;
  return (await usageNow(storeId, "ai_cost_month_micros")) < limit;
}

/**
 * What a site's AI can do, for a screen that only shows or hides an AI button and calls no model: flags, the text model's and the
 * embedding space's names and the similarity limit, never a key or an address. A store at its plan's AI allowance answers all false, as
 * `aiFor()` gives it no connection. Code about to call a model asks `aiFor()` itself.
 */
export type AiAbilities = {
  text: boolean;
  sees: boolean;
  pictures: boolean;
  pictureEdit: boolean;
  /** Speech to text (the AI manager's hands-free voice). */
  hear: boolean;
  /** Hear and speak: both voice models and a voice (`canSpeak()`, the AI manager). */
  speak: boolean;
  /** Text to speech: a speech model and a voice (the page studio reads this as its speak). */
  speech: boolean;
  live: boolean;
  embeds: boolean;
  source: "store" | "platform" | null;
  textModel: string | null;
  space: string | null;
  minSimilarity: number | null;
};

/** Abilities are kept a minute per site and server instance, no longer than the limits' memo (`limits.ts`); a save forgets them all. */
const ABILITIES_FRESH_MS = 60_000;
const abilitiesMemo = new Map<string, { at: number; value: AiAbilities }>();

/**
 * What a site's AI can do is of the request, never of a prerender: the connection's read used to make a page that asks it render per
 * request, and a kept answer reads nothing, so a page's shell could otherwise be built with the abilities of the moment it was built.
 * Outside a request (a script, a test, a cached function, a job after the response) there is nothing to wait for.
 */
async function requestOnly(): Promise<void> {
  try {
    await connection();
  } catch (error) {
    unstable_rethrow(error);
  }
}

/** What a site's AI can do (`AiAbilities`), kept a minute per instance: no statement to `commerce.ai_providers` while the memo is warm. */
export async function aiAbilities(storeId: string | null): Promise<AiAbilities> {
  await requestOnly();
  const key = storeId ?? "kaizen";
  const now = Date.now();
  const kept = abilitiesMemo.get(key);
  if (kept && now - kept.at < ABILITIES_FRESH_MS) return kept.value;
  const value = abilitiesOf(await aiFor(storeId));
  abilitiesMemo.set(key, { at: now, value });
  return value;
}

/** What a connection can do, as `aiAbilities()` answers it (pure; tests that fake `aiFor()` answer abilities with it too). */
export function abilitiesOf(c: AiConnection | null): AiAbilities {
  return {
    text: Boolean(c?.textModel),
    sees: Boolean(seeing(c)),
    pictures: Boolean(c?.image),
    pictureEdit: Boolean(c?.image?.editModel),
    hear: Boolean(c?.transcriptionModel && c.voice !== null),
    speak: canSpeak(c),
    speech: Boolean(c?.speechModel && c?.speechVoice && c.voice !== null),
    live: Boolean(c?.textModel && c?.live),
    embeds: Boolean(c?.space),
    source: c?.source ?? null,
    textModel: c?.textModel ?? null,
    space: c?.space ?? null,
    minSimilarity: c ? c.minSimilarity : null,
  };
}

/** Forgets every site's abilities: a save of the platform's provider changes every store that answers with it. Tests call it too. */
export function forgetAiAbilities(): void {
  abilitiesMemo.clear();
}

/**
 * The tag of cached reads that depend on which AI a site has (the chat widget, D81): one per store, `ai:kaizen` for Kaizena Flow's own.
 * `saveAiSettings()` and `removeAiSettings()` refresh the tag of the site they changed, and only that one: a store's save never expires
 * another store's pages. A read for a store that may answer with Kaizena Flow's provider carries the platform's tag too.
 */
export const aiTag = (storeId: string | null) => `ai:${storeId ?? "kaizen"}`;
/** The platform's own AI tag (`aiTag(null)`). */
export const AI_TAG = aiTag(null);

export type SaveResult = { ok: true } | { ok: false; problems: string[] };

/** A key sealed for keeping, with the hint shown again. */
type Sealed = { encrypted: string; hint: string };
type Endpoint = { provider: AiProviderId; baseUrl: string | null };
/** A part of the settings that may come from another provider (D959): where it goes, and a key pasted for it in this save. */
type KeyPart = { slot: AiKeySlot; at: Endpoint | null; pasted: string };
const sameAt = (a: Endpoint, b: Endpoint) => a.provider === b.provider && (a.baseUrl ?? null) === (b.baseUrl ?? null);

/** Each part's words in a problem. */
const PART_WORDS: Record<AiKeySlot, string> = {
  search: "search by meaning",
  voice: "the voice",
  image: "pictures",
  live: "the live voice",
  conversation: "conversations",
  background: "background work",
  quick: "quick reads",
};

/** The keys a save may keep (D959): the main one, the pictures' and the live voice's in their columns, and each route's. */
const keptKeys = z.object({
  provider: col.text,
  base_url: col.text.nullable(),
  api_key_encrypted: col.text,
  api_key_hint: col.text,
  image_provider: col.text.nullable(),
  image_base_url: col.text.nullable(),
  image_api_key_encrypted: col.text.nullable(),
  image_api_key_hint: col.text.nullable(),
  live_provider: col.text.nullable(),
  live_base_url: col.text.nullable(),
  live_api_key_encrypted: col.text.nullable(),
  live_api_key_hint: col.text.nullable(),
  routes: z.unknown(),
});
/**
 * The keys a row keeps for its parts now (D959), in the form's order (`AI_KEY_SLOTS`), each with where it goes: pictures' and the live
 * voice's in their columns, the others' in their routes. A part that shares a key keeps none.
 */
function savedKeys(row: Record<string, unknown> | null | undefined): (Endpoint & Sealed & { slot: AiKeySlot })[] {
  if (!row) return [];
  const routes = readRoutes(row.routes);
  return AI_KEY_SLOTS.flatMap((slot): (Endpoint & Sealed & { slot: AiKeySlot })[] => {
    if (slot === "image" || slot === "live") {
      const provider = row[`${slot}_provider`];
      const encrypted = row[`${slot}_api_key_encrypted`];
      const base = row[`${slot}_base_url`];
      return provider && encrypted
        ? [{ slot, provider: String(provider) as AiProviderId, baseUrl: base ? String(base) : null, encrypted: String(encrypted), hint: String(row[`${slot}_api_key_hint`] ?? "") }]
        : [];
    }
    const route = routes[slot];
    return route?.provider && route.key ? [{ slot, provider: route.provider, baseUrl: null, encrypted: route.key, hint: route.hint ?? "" }] : [];
  });
}

/**
 * The key each part takes (D959), as `keySources()` shows it: the key pasted for the part, or its own saved one for the same provider,
 * kept as its own; the main key (`"main"`) on the main provider; else `"shared"`, the key another part keeps for its provider, which
 * the part keeps no copy of, so a new key pasted there reaches it. A key saved by a part that moved to another provider is taken over by
 * the first part still on that one. Missing (undefined) where there is none: the save then asks for it.
 */
export function partKeys(
  main: Endpoint,
  parts: KeyPart[],
  saved: (Endpoint & Sealed & { slot: AiKeySlot })[],
  seal: (plain: string) => Sealed,
): Partial<Record<AiKeySlot, Sealed | "main" | "shared">> {
  const out: Partial<Record<AiKeySlot, Sealed | "main" | "shared">> = {};
  for (const part of parts) {
    const where = part.at;
    if (!where) continue;
    const ownSaved = saved.find((key) => key.slot === part.slot && sameAt(key, where));
    if (part.pasted) out[part.slot] = seal(part.pasted);
    else if (ownSaved) out[part.slot] = { encrypted: ownSaved.encrypted, hint: ownSaved.hint };
    else if (sameAt(main, where)) out[part.slot] = "main";
  }
  for (const part of parts) {
    const where = part.at;
    if (!where || out[part.slot]) continue;
    const held = parts.some((other) => other.at && sameAt(other.at, where) && typeof out[other.slot] === "object");
    const left = saved.find((key) => sameAt(key, where));
    if (held) out[part.slot] = "shared";
    else if (left) out[part.slot] = { encrypted: left.encrypted, hint: left.hint };
  }
  return out;
}

/**
 * Saves Kaizen's provider (`storeId` null, platform admins) or a store's own
 * (owners). A new key replaces the saved one; left empty, the saved one
 * stays, unless the provider or its address changed, which needs a new key.
 */
export async function saveAiSettings(accountId: string, storeId: string | null, raw: unknown): Promise<SaveResult> {
  const parsed = aiProviderInput.safeParse(raw);
  if (!parsed.success) return { ok: false, problems: [...new Set(parsed.error.issues.map((issue) => issue.message))] };
  const input = parsed.data;
  const baseUrl = input.provider === "custom" ? (checkBaseUrl(input.baseUrl) as { ok: true; url: string }).url : null;
  const current = await typedRow(
    keptKeys,
    sql`select provider, base_url, api_key_encrypted, api_key_hint, image_provider, image_base_url, image_api_key_encrypted, image_api_key_hint,
      live_provider, live_base_url, live_api_key_encrypted, live_api_key_hint, routes
    from commerce.ai_providers where ${owned(storeId)}`,
  );
  const sameEndpoint = current && current.provider === input.provider && current.base_url === baseUrl;
  const box = encryptionKey();
  const pastedAny = [input.apiKey, input.imageApiKey, input.liveApiKey, input.searchApiKey, input.voiceApiKey, ...AI_WORKS.map((w) => input[`${w}ApiKey`])].some(Boolean);
  if (pastedAny && !box) return { ok: false, problems: ["Kaizena Flow cannot keep the key safe right now, so it was not saved. Try again later."] };
  const sealed = new Map<string, Sealed>();
  const seal = (plain: string): Sealed => {
    const kept = sealed.get(plain);
    if (kept) return kept;
    const made = { encrypted: encryptSecret(plain, box as Buffer), hint: keyHint(plain) };
    sealed.set(plain, made);
    return made;
  };
  let main: Sealed | null = null;
  if (input.apiKey) main = seal(input.apiKey);
  else if (sameEndpoint && current) main = { encrypted: current.api_key_encrypted, hint: current.api_key_hint };
  else return { ok: false, problems: [`Paste an API key for ${providerInfo(input.provider).name}.`] };

  // Every part that may come from another provider (D959), in the form's order, and the keys saved for each now.
  const imageBaseUrl = input.imageProvider === "custom" ? (checkBaseUrl(input.imageBaseUrl) as { ok: true; url: string }).url : null;
  const liveBaseUrl = input.liveProvider === "custom" ? (checkBaseUrl(input.liveBaseUrl) as { ok: true; url: string }).url : null;
  const at = (provider: AiProviderId | null, base: string | null = null) => (provider ? { provider, baseUrl: base } : null);
  const parts: KeyPart[] = [
    { slot: "search", at: at(input.searchProvider), pasted: input.searchApiKey },
    { slot: "voice", at: at(input.voiceProvider), pasted: input.voiceApiKey },
    { slot: "image", at: at(input.imageProvider, imageBaseUrl), pasted: input.imageApiKey },
    { slot: "live", at: at(input.liveProvider, liveBaseUrl), pasted: input.liveApiKey },
    ...AI_WORKS.map((work): KeyPart => ({ slot: work, at: at(input[`${work}Provider`]), pasted: input[`${work}ApiKey`] })),
  ];
  const keys = partKeys({ provider: input.provider, baseUrl }, parts, savedKeys(current), seal);
  const problems = parts.filter((part) => part.at && !keys[part.slot]).map((part) => `Paste an API key for ${PART_WORDS[part.slot]} from ${providerInfo((part.at as { provider: AiProviderId }).provider).name}.`);
  if (problems.length > 0) return { ok: false, problems };
  // A part keeps a key only where it has one of its own; one that uses the main key or shares another part's keeps none.
  const own = (slot: AiKeySlot): Sealed | null => {
    const key = keys[slot];
    return typeof key === "object" ? key : null;
  };
  const image = own("image");
  const live = own("live");
  const routes: Partial<Record<"search" | "voice" | AiWork, StoredRoute>> = {};
  const route = (slot: "search" | "voice" | AiWork, provider: AiProviderId | null, model: string | null): StoredRoute => ({
    provider,
    key: own(slot)?.encrypted ?? null,
    hint: own(slot)?.hint ?? null,
    model,
  });
  if (input.searchProvider) routes.search = route("search", input.searchProvider, null);
  if (input.voiceProvider) routes.voice = route("voice", input.voiceProvider, null);
  for (const work of AI_WORKS) {
    const model = input[`${work}Model`];
    if (model) routes[work] = route(work, input[`${work}Provider`], model);
  }

  await db().execute(sql`
    insert into commerce.ai_providers (
      store_id, provider, base_url, api_key_encrypted, api_key_hint, embedding_model, text_model, vision_model,
      transcription_model, speech_model, speech_voice,
      image_model, image_provider, image_base_url, image_api_key_encrypted, image_api_key_hint, image_quality, image_edit_model,
      live_model, live_voice, live_provider, live_base_url, live_api_key_encrypted, live_api_key_hint,
      min_similarity, embedding_eu_only, text_eu_only, zero_data_retention, fallback_models, routes, enabled, updated_by
    ) values (
      ${storeId}::uuid, ${input.provider}, ${baseUrl}, ${main.encrypted}, ${main.hint}, ${input.embeddingModel}, ${input.textModel}, ${input.visionModel},
      ${input.transcriptionModel}, ${input.speechModel}, ${input.speechVoice},
      ${input.imageModel}, ${input.imageProvider}, ${imageBaseUrl},
      ${image?.encrypted ?? null}, ${image?.hint ?? null},
      ${input.imageQuality}, ${input.imageEditModel},
      ${input.liveModel}, ${input.liveVoice}, ${input.liveProvider}, ${liveBaseUrl},
      ${live?.encrypted ?? null}, ${live?.hint ?? null},
      ${input.minSimilarity}, ${input.embeddingEuOnly}, ${input.textEuOnly}, ${input.zeroDataRetention}, ${pgTextArray(input.fallbackModels)}::text[],
      ${JSON.stringify(routes)}::jsonb, ${input.enabled}, ${accountId}::uuid
    )
    on conflict (store_id) do update set
      provider = excluded.provider, base_url = excluded.base_url,
      api_key_encrypted = excluded.api_key_encrypted, api_key_hint = excluded.api_key_hint,
      embedding_model = excluded.embedding_model, text_model = excluded.text_model, vision_model = excluded.vision_model,
      transcription_model = excluded.transcription_model, speech_model = excluded.speech_model, speech_voice = excluded.speech_voice,
      image_model = excluded.image_model, image_provider = excluded.image_provider, image_base_url = excluded.image_base_url,
      image_api_key_encrypted = excluded.image_api_key_encrypted, image_api_key_hint = excluded.image_api_key_hint,
      image_quality = excluded.image_quality, image_edit_model = excluded.image_edit_model,
      live_model = excluded.live_model, live_voice = excluded.live_voice, live_provider = excluded.live_provider,
      live_base_url = excluded.live_base_url, live_api_key_encrypted = excluded.live_api_key_encrypted,
      live_api_key_hint = excluded.live_api_key_hint,
      min_similarity = excluded.min_similarity, embedding_eu_only = excluded.embedding_eu_only,
      text_eu_only = excluded.text_eu_only, zero_data_retention = excluded.zero_data_retention, fallback_models = excluded.fallback_models,
      routes = excluded.routes, enabled = excluded.enabled, updated_at = now(), updated_by = excluded.updated_by
  `);
  await audit(accountId, storeId, storeId ? "ai.saved" : "ai.platform_saved", {
    provider: input.provider,
    baseUrl,
    embeddingModel: input.embeddingModel,
    textModel: input.textModel,
    visionModel: input.visionModel,
    transcriptionModel: input.transcriptionModel,
    speechModel: input.speechModel,
    speechVoice: input.speechVoice,
    imageModel: input.imageModel,
    imageProvider: input.imageProvider,
    imageBaseUrl,
    imageQuality: input.imageQuality,
    imageEditModel: input.imageEditModel,
    minSimilarity: input.minSimilarity,
    enabled: input.enabled,
    newKey: Boolean(input.apiKey),
    newImageKey: Boolean(input.imageProvider && input.imageApiKey),
    liveModel: input.liveModel,
    liveVoice: input.liveVoice,
    liveProvider: input.liveProvider,
    liveBaseUrl,
    newLiveKey: Boolean(input.liveProvider && input.liveApiKey),
    // Which part comes from where (D959), never a key.
    searchProvider: input.searchProvider,
    voiceProvider: input.voiceProvider,
    works: Object.fromEntries(AI_WORKS.flatMap((work) => (routes[work] ? [[work, { provider: routes[work].provider, model: routes[work].model }]] : []))),
    newPartKeys: parts.filter((part) => part.at && part.pasted).map((part) => part.slot),
  });
  forgetAiAbilities();
  refreshTag(aiTag(storeId));
  return { ok: true };
}

/** Forgets a store's own provider (back to Kaizen's), or Kaizen's (no AI for stores without their own). */
export async function removeAiSettings(accountId: string, storeId: string | null): Promise<void> {
  const rows = await db().execute<Row>(sql`delete from commerce.ai_providers where ${owned(storeId)} returning provider`);
  if (rows.length > 0) await audit(accountId, storeId, storeId ? "ai.removed" : "ai.platform_removed", {});
  forgetAiAbilities();
  refreshTag(aiTag(storeId));
}

/** How many stores use their own provider, for Kaizen's page. */
export async function countStoresWithOwnAi(): Promise<number> {
  const [row] = await readDb().execute<Row>(sql`select count(*)::int as n from commerce.ai_providers where store_id is not null and enabled`);
  return Number(row?.n ?? 0);
}

// The client --------------------------------------------------------------

/**
 * Whether a provider's refusal means its account is out of credits: Vercel AI Gateway's and OpenRouter's 402, Anthropic's "credit
 * balance is too low", OpenAI's `insufficient_quota` (a 429 that waiting never fixes). It is nobody's bug and no retry helps: only
 * whoever holds the account can top it up, so the AI manager says who that is (`outOfCreditsWords()` in `src/server/owner-assistant.ts`)
 * and every other screen shows `OUT_OF_CREDITS_MESSAGE` in place of the provider's billing text. Server-only on purpose: in `src/lib` it would ship to every admin page (the route budget's bytes).
 */

const SAID = /credit balance is too low|insufficient[ _-]?(?:funds|quota|credits?|balance)|exceeded your current quota|out of credits|exceeds your available credits|quota[ _]exceeded/i;

export function outOfCredits(status: number | null, message: string): boolean {
  return status === 402 || SAID.test(message);
}

/** What a screen shows for it, whoever's account it is: calm, true for every provider, and no billing advice meant for someone else. */
export const OUT_OF_CREDITS_MESSAGE = "The AI provider's account is out of credits, so the AI can't do this right now.";

/** A provider did not answer as asked; `status` is its HTTP status, when there was one. */
export class AiError extends Error {
  /**
   * The provider's account is out of credits (`src/server/ai.ts`): no retry helps, and the message is the calm
   * `OUT_OF_CREDITS_MESSAGE` every screen that shows an AI error can show, not the provider's billing text.
   */
  readonly outOfCredits: boolean;

  constructor(
    message: string,
    readonly status: number | null = null,
    /** The answer stopped at its output limit (code review FA3): asked again with more room, it may finish. */
    readonly cut = false,
  ) {
    const empty = outOfCredits(status, message);
    super(empty ? OUT_OF_CREDITS_MESSAGE : message);
    this.name = "AiError";
    this.outOfCredits = empty;
  }
}

/**
 * A provider's refusal as an `AiError`; one log line when its account is out of credits, naming the provider and whose account it is
 * (never the key, the address or the provider's words). Kaizena Flow's own account is an error for the incident log; a store's own
 * key is the store's to top up, so only a warning.
 */
export function providerRefusal(provider: AiProviderId, message: string, status: number | null, source?: AiConnection["source"]): AiError {
  const error = new AiError(message, status);
  if (error.outOfCredits) log(source === "store" ? "warn" : "error", "ai.out_of_credits", { provider, status, source });
  return error;
}

/** What a call used, in a form to record (D106). */
type Metered<T> = {
  value: T;
  amounts?: Partial<UsageAmounts>;
  estimated?: boolean;
  /** What the answer adds to the row's context (bloat review step 1.19: the round called `load_tools`). */
  context?: Pick<UsageContext, "loadedTools">;
};

/**
 * Runs a call to a model and records it as usage (D106): once, however
 * many times it is tried inside, with the tokens the provider reported or,
 * where it reported none, an estimate marked as such. A failure is
 * recorded too and thrown on.
 */
async function metered<T>(connection: AiConnection, meter: { kind: AiKind; provider: AiProviderId; model: string }, run: () => Promise<Metered<T>>): Promise<T> {
  const context = connection.usage;
  if (!context) return (await run()).value;
  const event = { source: connection.source, provider: meter.provider, model: meter.model, kind: meter.kind };
  let result: Metered<T>;
  try {
    result = await run();
  } catch (error) {
    await recordUsage(context, { ...event, failed: true });
    throw error;
  }
  await recordUsage(result.context ? { ...context, ...result.context } : context, { ...event, amounts: result.amounts, estimated: result.estimated });
  return result.value;
}

/** Tokens an answer reports, else counted from the text sent and received; `estimated` says which. */
function tokensOrEstimate(usage: unknown, sent: number, received: number): { amounts: Partial<UsageAmounts>; estimated: boolean } {
  const reported = readTokens(usage);
  return reported
    ? { amounts: reported, estimated: false }
    : { amounts: { inputTokens: estimateTokens(sent), outputTokens: estimateTokens(received) }, estimated: true };
}

/** The characters of the words in messages (pictures in them are not counted). */
function wordsIn(messages: (ChatMessage | ToolChatMessage)[]): number {
  let total = 0;
  for (const message of messages) {
    const content = (message as { content?: unknown }).content;
    if (typeof content === "string") total += content.length;
    else if (Array.isArray(content)) for (const part of content as ContentPart[]) if (part.type === "text") total += part.text.length;
    for (const call of (message as { tool_calls?: ToolCall[] }).tool_calls ?? []) total += call.function.name.length + call.function.arguments.length;
  }
  return total;
}

const EU = { scope: "zone", geoRegion: "eu" } as const;

/** Vercel AI Gateway's options for a request: EU data centres and zero retention, as set. */
function gatewayOptions(connection: AiConnection, euOnly: boolean, withFallback = false, provider: AiProviderId = connection.provider): Record<string, unknown> {
  if (!providerInfo(provider).gateway) return {};
  const gateway: Record<string, unknown> = {};
  if (euOnly) gateway.inferenceRegion = EU;
  if (connection.zeroDataRetention) gateway.zeroDataRetention = true;
  // Text calls only (F1): when the text model fails the gateway tries these in order, within the same region and retention rules.
  if (withFallback && (connection.fallbackModels?.length ?? 0) > 0) gateway.models = connection.fallbackModels;
  return Object.keys(gateway).length > 0 ? { providerOptions: { gateway } } : {};
}

async function post(
  connection: Pick<AiConnection, "apiUrl" | "apiKey" | "provider"> & { source?: AiConnection["source"] },
  path: string,
  body: Record<string, unknown>,
  timeoutMs: number,
): Promise<Row> {
  let response: Response;
  try {
    response = await fetch(`${connection.apiUrl}${path}`, {
      method: "POST",
      headers: { authorization: `Bearer ${connection.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify(body),
      // A provider's address is set by an admin or a store owner: never follow it elsewhere.
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === "TimeoutError";
    throw new AiError(timedOut ? `No answer within ${timeoutMs / 1000} seconds.` : "The provider could not be reached.");
  }
  const text = await response.text();
  let json: Row = {};
  try {
    json = JSON.parse(text) as Row;
  } catch {
    // Not JSON: the status says enough.
  }
  if (!response.ok) {
    const error = json.error as Row | string | undefined;
    const message = typeof error === "string" ? error : typeof error?.message === "string" ? error.message : text.slice(0, 200);
    if (connection.provider === "openai_eu" && /geography restrictions/i.test(message)) {
      throw new AiError(
        "This key is from an OpenAI project without European data residency, and eu.api.openai.com takes keys only from one with it. Paste a key from an EU project, or choose OpenAI.",
        response.status,
      );
    }
    throw providerRefusal(connection.provider, message || `The provider answered ${response.status}.`, response.status, connection.source);
  }
  return json;
}

/** Where a gateway request ran (`eu`, `us`), when the answer says. */
function servedRegion(json: Row | undefined): string | null {
  const gateway = ((json?.provider_metadata ?? json?.providerMetadata) as Row | undefined)?.gateway as Row | undefined;
  const attempts = ((gateway?.routing as Row | undefined)?.modelAttempts ?? []) as Row[];
  for (const attempt of attempts) {
    for (const provider of (attempt.providerAttempts ?? []) as Row[]) {
      const region = (provider.inferenceEndpoint as Row | null | undefined)?.geoRegion;
      if (typeof region === "string") return region;
    }
  }
  return null;
}

export type Embeddings = { vectors: number[][]; region: string | null };

/** Vectors for texts, in order, from the connection's embedding model. */
export async function embedTexts(connection: AiConnection, texts: string[], timeoutMs = 10_000): Promise<Embeddings> {
  const model = connection.embeddingModel;
  if (!model) throw new AiError("No embedding model is set.");
  if (texts.length === 0) return { vectors: [], region: null };
  // Search by meaning may come from a provider of its own (D959); a connection made by hand has none, and uses its own.
  const search = connection.search === undefined ? connection : connection.search;
  if (!search) throw new AiError("Search by meaning has no key for its provider: save one in the AI settings.");
  if (search.provider === "anthropic") throw new AiError("Anthropic makes no embedding model: search by meaning needs another provider.");
  return metered(connection, { kind: "embedding", provider: search.provider, model }, async () => {
    const json = await post(search, "/embeddings", { model, input: texts, ...gatewayOptions(connection, connection.embeddingEuOnly, false, search.provider) }, timeoutMs);
    const data = ((json.data ?? []) as Row[]).slice().sort((a, b) => Number(a.index) - Number(b.index));
    const vectors = data.map((item) => item.embedding as number[]);
    if (vectors.length !== texts.length || vectors.some((v) => !Array.isArray(v) || v.length === 0 || v.length !== vectors[0].length)) {
      throw new AiError("The provider's answer did not hold one vector per text.");
    }
    return { value: { vectors, region: servedRegion(json) }, ...tokensOrEstimate(json.usage, texts.reduce((n, t) => n + t.length, 0), 0) };
  });
}

/** Tuning a text model may refuse, and which models refused which (per server instance). */
const TUNING = ["temperature", "reasoning_effort"];
const refusedTuning = new Map<string, Set<string>>();

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string | ContentPart[] };

/** Part of a message: words, or a picture for a model that sees them (D89), in the provider's own form (`imagePart()`). */
export type ContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: string | { url: string } };

/**
 * A picture as part of a message, from its bytes as a `data:` address, so
 * the provider never fetches anything of ours. Mistral takes the address
 * itself; the others an object holding it.
 */
export function imagePart(connection: AiConnection, bytes: Uint8Array, contentType: string): ContentPart {
  const url = `data:${contentType};base64,${Buffer.from(bytes).toString("base64")}`;
  return { type: "image_url", image_url: connection.provider === "mistral" ? url : { url } };
}

/** A reply from the connection's text model, as plain text. */
export async function completeText(
  connection: AiConnection,
  messages: ChatMessage[],
  options: { maxTokens?: number; timeoutMs?: number; temperature?: number; reasoningEffort?: "low" } = {},
): Promise<{ text: string; region: string | null }> {
  const textModel = connection.textModel;
  if (!textModel) throw new AiError("No text model is set.");
  return metered(connection, { kind: "text", provider: connection.provider, model: textModel }, () => completeTextOnce(connection, messages, options));
}

async function completeTextOnce(
  connection: AiConnection,
  messages: ChatMessage[],
  options: { maxTokens?: number; timeoutMs?: number; temperature?: number; reasoningEffort?: "low" },
): Promise<Metered<{ text: string; region: string | null }>> {
  const limit = options.maxTokens ?? 1000;
  if (connection.provider === "anthropic") {
    // Claude through its own API (D958): it takes no temperature (its newer models refuse one), and how hard it thinks is its effort.
    const answer = await (await claude()).askClaude(connection, messages, [], { maxTokens: limit, timeoutMs: options.timeoutMs ?? 30_000, effort: options.reasoningEffort });
    return { value: { text: answer.text, region: answer.region }, ...tokensOrEstimate(answer.usage, wordsIn(messages), answer.text.length) };
  }
  // Tuning some models refuse (reasoning models take no temperature; others know no reasoning effort),
  // left out once refused, and remembered, so later calls ask once.
  const model = `${connection.apiUrl}|${connection.textModel}`;
  const refused = refusedTuning.get(model) ?? new Set<string>();
  const tuning: Record<string, unknown> = {
    ...(options.temperature === undefined ? {} : { temperature: options.temperature }),
    ...(options.reasoningEffort === undefined ? {} : { reasoning_effort: options.reasoningEffort }),
  };
  for (const name of refused) delete tuning[name];
  const ask = () =>
    post(
      connection,
      "/chat/completions",
      {
        model: connection.textModel,
        messages,
        // OpenAI's newer models take only the second name; for reasoning models it counts their reasoning too.
        ...(connection.provider === "openai" || connection.provider === "openai_eu" ? { max_completion_tokens: limit } : { max_tokens: limit }),
        ...tuning,
        ...gatewayOptions(connection, connection.textEuOnly, true),
      },
      options.timeoutMs ?? 30_000,
    );
  let json: Row | null = null;
  while (!json) {
    try {
      json = await ask();
    } catch (error) {
      // Asked again without the tuning the model refused, rather than failing.
      const name = error instanceof AiError && error.status === 400 ? TUNING.find((n) => n in tuning && error.message.includes(n.split("_")[0])) : undefined;
      if (!name) throw error;
      delete tuning[name];
      refused.add(name);
      refusedTuning.set(model, refused);
    }
  }
  const choice = ((json.choices ?? []) as Row[])[0];
  const message = choice?.message as Row | undefined;
  if (typeof message?.content !== "string" || !message.content.trim()) {
    const cut = choice?.finish_reason === "length";
    throw new AiError(cut ? "The answer was cut off at its length limit." : "The provider's answer held no text.");
  }
  return {
    value: { text: message.content, region: servedRegion(message) ?? servedRegion(json) },
    ...tokensOrEstimate(json.usage, wordsIn(messages), message.content.length),
  };
}

/** Anthropic's own API (D958), loaded only for a call that goes to it (`src/server/ai-anthropic.ts`). */
const claude = () => import("./ai-anthropic");

/**
 * A conversation as an OpenAI-style provider takes it: tool answers framed as data (`toolData()`), and system messages that follow one
 * another joined into one (the AI manager sends its unchanging instructions and what changes between turns apart, for Claude's cache, FA1),
 * since some providers take a single system message only.
 */
export function openAiMessages(messages: ToolChatMessage[]): ToolChatMessage[] {
  const out: ToolChatMessage[] = [];
  for (const m of messages) {
    const last = out.at(-1);
    if (m.role === "system" && last?.role === "system") out[out.length - 1] = { ...last, content: `${last.content}\n\n${m.content}` };
    else out.push(m.role === "tool" ? { ...m, content: toolData(m.content) } : m);
  }
  return out;
}

/** Tool answers framed as data (`toolData()`), as every round sends them (and as the agents' safety eval tests them). */
const framed = (messages: ToolChatMessage[]): ToolChatMessage[] => messages.map((m) => (m.role === "tool" ? { ...m, content: toolData(m.content) } : m));

/** A round of Claude's with tools as `chatWithTools()` answers one, with its tokens. */
function claudeStep(
  answer: { text: string; toolCalls: ToolCall[]; usage: unknown; cut?: boolean },
  messages: ToolChatMessage[],
  tools: ToolDefinition[],
): Metered<ToolStep> {
  const content = answer.text.trim() ? answer.text : null;
  return {
    value: { content, toolCalls: answer.toolCalls, ...(answer.cut && { cut: true }) },
    ...tokensOrEstimate(answer.usage, wordsIn(messages) + JSON.stringify(tools).length, answer.text.length + answer.toolCalls.reduce((n, c) => n + c.function.arguments.length, 0)),
  };
}

// The chat agent (D81) ----------------------------------------------------

/** A message in a conversation with tools: the model may ask for tools, and each answer goes back as a `tool` message. */
export type ToolChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };

/** One step's answer: its text or the tools it asks for; `cut` when its text stopped at the output limit (code review FA3). */
export type ToolStep = { content: string | null; toolCalls: ToolCall[]; cut?: boolean };

/** A tool the model may call: its name, what it does, and its arguments as JSON Schema. */
export type ToolDefinition = { name: string; description: string; parameters: Record<string, unknown> };

/** The output limit of a round with tools when the caller gives none: `chatWithTools()`'s and `streamWithTools()`'s (bloat review step 1.19). */
export const CHAT_TOOLS_MAX_TOKENS = 800;
export const STREAM_TOOLS_MAX_TOKENS = 1200;
/** A streamed round's limit when it is asked again after it was cut at the limit above (code review FA3): room for a large tool call. */
export const STREAM_TOOLS_RETRY_MAX_TOKENS = 4000;

/** One step of a conversation with tools: the model's text, or the tools it asks for. */
export async function chatWithTools(
  connection: AiConnection,
  messages: ToolChatMessage[],
  tools: ToolDefinition[],
  options: { maxTokens?: number; timeoutMs?: number } = {},
): Promise<{ content: string | null; toolCalls: ToolCall[] }> {
  const textModel = connection.textModel;
  if (!textModel) throw new AiError("No text model is set.");
  return metered(connection, { kind: "text", provider: connection.provider, model: textModel }, () => chatWithToolsOnce(connection, messages, tools, options));
}

async function chatWithToolsOnce(
  connection: AiConnection,
  messages: ToolChatMessage[],
  tools: ToolDefinition[],
  options: { maxTokens?: number; timeoutMs?: number },
): Promise<Metered<{ content: string | null; toolCalls: ToolCall[] }>> {
  const limit = options.maxTokens ?? CHAT_TOOLS_MAX_TOKENS;
  if (connection.provider === "anthropic") {
    const answer = await (await claude()).askClaude(connection, framed(messages), tools, { maxTokens: limit, timeoutMs: options.timeoutMs ?? 30_000, cache: true });
    return claudeStep(answer, messages, tools);
  }
  const json = await post(
    connection,
    "/chat/completions",
    {
      model: connection.textModel,
      messages: openAiMessages(messages),
      tools: tools.map((tool) => ({ type: "function", function: tool })),
      tool_choice: "auto",
      ...(connection.provider === "openai" || connection.provider === "openai_eu" ? { max_completion_tokens: limit } : { max_tokens: limit }),
      ...gatewayOptions(connection, connection.textEuOnly, true),
    },
    options.timeoutMs ?? 30_000,
  );
  const message = (((json.choices ?? []) as Row[])[0]?.message ?? {}) as Row;
  const toolCalls = ((message.tool_calls ?? []) as Row[])
    .filter((call) => (call.function as Row | undefined)?.name)
    .map((call, index) => ({
      id: String(call.id ?? `call-${index}`),
      type: "function" as const,
      function: { name: String((call.function as Row).name), arguments: String((call.function as Row).arguments ?? "{}") },
    }));
  const content = typeof message.content === "string" && message.content.trim() ? message.content : null;
  if (!content && toolCalls.length === 0) throw new AiError("The provider's answer held no text.");
  return {
    value: { content, toolCalls },
    ...tokensOrEstimate(json.usage, wordsIn(messages) + JSON.stringify(tools).length, (content?.length ?? 0) + toolCalls.reduce((n, c) => n + c.function.arguments.length, 0)),
  };
}

/**
 * One step of a conversation with tools, streamed (D94): the text is handed
 * to `onText` as it comes, and the tools asked for are put together from
 * their pieces, so the answer is the same as `chatWithTools`'s.
 */
export async function streamWithTools(
  connection: AiConnection,
  messages: ToolChatMessage[],
  tools: ToolDefinition[],
  onText: (delta: string) => void,
  options: {
    maxTokens?: number;
    /** The round is asked again after it was cut at its limit: `STREAM_TOOLS_RETRY_MAX_TOKENS` instead of the default (FA3). */
    larger?: boolean;
    timeoutMs?: number;
    signal?: AbortSignal;
    onTokens?: (tokens: number) => void;
    /** The round's tokens as usage records them, once per call (bloat review step 1.19): the turn's round log reads them. */
    onUsage?: (usage: { inputTokens: number; outputTokens: number; cachedInputTokens: number }) => void;
    /** What the answer adds to its usage row's context, worked out from the answer once it is whole. */
    usageOf?: (answer: { content: string | null; toolCalls: ToolCall[] }) => Pick<UsageContext, "loadedTools">;
  } = {},
): Promise<ToolStep> {
  const textModel = connection.textModel;
  if (!textModel) throw new AiError("No text model is set.");
  return metered(connection, { kind: "text", provider: connection.provider, model: textModel }, async () => {
    const answer = await streamWithToolsOnce(connection, messages, tools, onText, {
      ...options,
      maxTokens: options.maxTokens ?? (options.larger ? STREAM_TOOLS_RETRY_MAX_TOKENS : undefined),
    });
    // The tokens the round used, in and out (reported, or estimated as usage records them), for a turn's ceiling (code review 0.8).
    options.onTokens?.((answer.amounts?.inputTokens ?? 0) + (answer.amounts?.outputTokens ?? 0));
    options.onUsage?.({
      inputTokens: answer.amounts?.inputTokens ?? 0,
      outputTokens: answer.amounts?.outputTokens ?? 0,
      cachedInputTokens: answer.amounts?.cachedInputTokens ?? 0,
    });
    return options.usageOf ? { ...answer, context: options.usageOf(answer.value) } : answer;
  });
}

/** Providers known to send the tokens used with a streamed answer when asked (`stream_options`); others are asked nothing new. */
const STREAM_USAGE = new Set<AiProviderId>(["openai", "openai_eu", "gateway", "google"]);

async function streamWithToolsOnce(
  connection: AiConnection,
  messages: ToolChatMessage[],
  tools: ToolDefinition[],
  onText: (delta: string) => void,
  options: { maxTokens?: number; timeoutMs?: number; signal?: AbortSignal },
): Promise<Metered<ToolStep>> {
  const limit = options.maxTokens ?? STREAM_TOOLS_MAX_TOKENS;
  if (connection.provider === "anthropic") {
    const answer = await (await claude()).askClaude(connection, framed(messages), tools, {
      maxTokens: limit,
      timeoutMs: options.timeoutMs ?? 60_000,
      signal: options.signal,
      onText,
      cache: true,
    });
    return claudeStep(answer, messages, tools);
  }
  const timeout = AbortSignal.timeout(options.timeoutMs ?? 60_000);
  let response: Response;
  try {
    response = await fetch(`${connection.apiUrl}/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${connection.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: connection.textModel,
        // Tool answers framed as data, as `chatWithTools()` sends them (and as the agents' safety eval tests them).
        messages: openAiMessages(messages),
        ...(tools.length > 0 && { tools: tools.map((tool) => ({ type: "function", function: tool })), tool_choice: "auto" }),
        stream: true,
        ...(STREAM_USAGE.has(connection.provider) && { stream_options: { include_usage: true } }),
        ...(connection.provider === "openai" || connection.provider === "openai_eu" ? { max_completion_tokens: limit } : { max_tokens: limit }),
        ...gatewayOptions(connection, connection.textEuOnly, true),
      }),
      redirect: "error",
      signal: options.signal ? AbortSignal.any([timeout, options.signal]) : timeout,
      cache: "no-store",
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new AiError(timeout.aborted ? `No answer within ${Math.round((options.timeoutMs ?? 60_000) / 1000)} seconds.` : "The provider could not be reached.");
  }
  if (!response.ok || !response.body) {
    const text = await response.text().catch(() => "");
    let message = text.slice(0, 200);
    try {
      const error = (JSON.parse(text) as Row).error as Row | string | undefined;
      message = typeof error === "string" ? error : typeof error?.message === "string" ? error.message : message;
    } catch {
      // Not JSON.
    }
    throw providerRefusal(connection.provider, message || `The provider answered ${response.status}.`, response.status, connection.source);
  }
  let content = "";
  const calls = new Map<number, { id: string; name: string; args: string }>();
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let usage: unknown = null;
  let finish: unknown = null;
  for (;;) {
    let read: ReadableStreamReadResult<string>;
    try {
      read = await reader.read();
    } catch (error) {
      // Cut while streaming: by the round's time it is the provider's slowness, said as such; a Stop is thrown on as it was.
      if (timeout.aborted && !options.signal?.aborted) throw new AiError(`No answer within ${Math.round((options.timeoutMs ?? 60_000) / 1000)} seconds.`);
      throw error;
    }
    const { done, value } = read;
    if (done) break;
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const data = line.startsWith("data:") ? line.slice(5).trim() : "";
      if (!data || data === "[DONE]") continue;
      let chunk: Row;
      try {
        chunk = JSON.parse(data) as Row;
      } catch {
        continue;
      }
      if (chunk.usage) usage = chunk.usage;
      const choice = ((chunk.choices ?? []) as Row[])[0];
      if (choice?.finish_reason) finish = choice.finish_reason;
      const delta = (choice?.delta ?? {}) as Row;
      if (typeof delta.content === "string" && delta.content) {
        content += delta.content;
        onText(delta.content);
      }
      for (const call of (delta.tool_calls ?? []) as Row[]) {
        const index = Number(call.index ?? 0);
        const current = calls.get(index) ?? { id: "", name: "", args: "" };
        const fn = (call.function ?? {}) as Row;
        if (typeof call.id === "string" && call.id) current.id = call.id;
        if (typeof fn.name === "string") current.name += fn.name;
        if (typeof fn.arguments === "string") current.args += fn.arguments;
        calls.set(index, current);
      }
    }
  }
  const toolCalls = [...calls.entries()]
    .sort(([a], [b]) => a - b)
    .filter(([, call]) => call.name)
    .map(([index, call]) => ({ id: call.id || `call-${index}`, type: "function" as const, function: { name: call.name, arguments: call.args || "{}" } }));
  const text = content.trim() ? content : null;
  const cut = finish === "length";
  // A tool call cut off at the limit carries half its arguments: never run, and said as cut so the round can be asked again (FA3).
  if (cut && (toolCalls.length > 0 || !text)) throw new AiError("The answer was cut off at its length limit.", null, true);
  if (!text && toolCalls.length === 0) throw new AiError("The provider's answer held no text.");
  return {
    value: { content: text, toolCalls, ...(cut && { cut: true }) },
    ...tokensOrEstimate(usage, wordsIn(messages) + JSON.stringify(tools).length, content.length + toolCalls.reduce((n, c) => n + c.function.arguments.length, 0)),
  };
}

/** Whether the connection can hear and speak: both voice models and a voice are set. */
export const canSpeak = (connection: AiConnection | null): connection is AiConnection =>
  Boolean(connection?.transcriptionModel && connection.speechModel && connection.speechVoice && connection.voice !== null);

/** Where the voice's calls go (D959): its own provider's, else the connection's own (one made by hand). */
function voiceOf(connection: AiConnection): AiRoute {
  const voice = connection.voice === undefined ? connection : connection.voice;
  if (!voice) throw new AiError("The voice has no key for its provider: save one in the AI settings.");
  return voice;
}

/** What a visitor said, written down by the connection's speech-to-text model. */
export async function transcribeAudio(connection: AiConnection, audio: Blob, fileName: string, language: string | null): Promise<string> {
  const model = connection.transcriptionModel;
  if (!model) throw new AiError("No speech-to-text model is set.");
  const voice = voiceOf(connection);
  return metered(connection, { kind: "transcription", provider: voice.provider, model }, async () => {
    const form = new FormData();
    form.set("model", model);
    form.set("file", audio, fileName);
    form.set("response_format", "json");
    if (language) form.set("language", language);
    const response = await send(voice, "/audio/transcriptions", form, 30_000);
    const json = (await response.json().catch(() => ({}))) as Row;
    // Some models report tokens, others the length of the recording.
    const usage = (json.usage ?? {}) as Row;
    const seconds = typeof usage.seconds === "number" ? usage.seconds : typeof json.duration === "number" ? json.duration : 0;
    return {
      value: typeof json.text === "string" ? json.text.trim() : "",
      amounts: { audioBytes: audio.size, audioSeconds: seconds, ...(readTokens(json.usage) ?? {}) },
    };
  });
}

/** Text read out by the connection's text-to-speech model and voice, as MP3. */
export async function speakText(connection: AiConnection, text: string): Promise<ArrayBuffer> {
  const model = connection.speechModel;
  const voice = connection.speechVoice;
  if (!model || !voice) throw new AiError("No text-to-speech model or voice is set.");
  const to = voiceOf(connection);
  return metered(connection, { kind: "speech", provider: to.provider, model }, async () => {
    const response = await send(to, "/audio/speech", JSON.stringify({ model, voice, input: text, response_format: "mp3" }), 30_000);
    return { value: await response.arrayBuffer(), amounts: { characters: text.length } };
  });
}

// Pictures (D92) -----------------------------------------------------------

/** A picture's shape; each model is asked for its nearest size. */
export type ImageShape = "landscape" | "portrait" | "square";
const IMAGE_SIZES: Record<ImageShape, string> = { landscape: "1536x1024", portrait: "1024x1536", square: "1024x1024" };
/** Options a picture model may refuse, and which models refused which (per server instance), as for text. */
const IMAGE_OPTIONS = ["size", "quality"];
const refusedImageOptions = new Map<string, Set<string>>();
/** The largest picture taken from a provider. */
const IMAGE_MAX_BYTES = 20 * 1024 * 1024;

/**
 * A picture made by the connection's picture model from a description,
 * through the OpenAI-compatible `/images/generations` that OpenAI and
 * others offer: its bytes, whatever their format. The model is only a
 * name in the settings, so a better one needs no change here; a size or
 * quality it does not take is left out and remembered.
 */
/** How a picture is asked for: its shape, how long to wait, and a quality that overrides the settings' own (a showcase's pictures ask for `high`). */
export type ImageOptions = { shape?: ImageShape; timeoutMs?: number; quality?: "high" };

export async function generateImage(connection: AiConnection, prompt: string, options: ImageOptions = {}): Promise<{ bytes: Uint8Array }> {
  const image = connection.image;
  if (!image) throw new AiError("No picture model is set.");
  return metered(connection, { kind: "image", provider: image.provider, model: image.model }, async () => {
    const made = await generateImageOnce(image, prompt, options);
    return { value: { bytes: made.bytes }, amounts: { images: 1, ...(readTokens(made.usage) ?? {}) } };
  });
}

async function generateImageOnce(image: ImageConnection, prompt: string, options: ImageOptions): Promise<{ bytes: Uint8Array; usage: unknown }> {
  const model = `${image.apiUrl}|${image.model}`;
  const refused = refusedImageOptions.get(model) ?? new Set<string>();
  const quality = options.quality ?? image.quality;
  const extra: Record<string, unknown> = {
    size: IMAGE_SIZES[options.shape ?? "landscape"],
    ...(quality ? { quality } : {}),
  };
  for (const name of refused) delete extra[name];
  let json: Row | null = null;
  while (!json) {
    try {
      json = await post(image, "/images/generations", { model: image.model, prompt: prompt.slice(0, 4000), n: 1, ...extra }, options.timeoutMs ?? 150_000);
    } catch (error) {
      const name = error instanceof AiError && error.status === 400 ? IMAGE_OPTIONS.find((n) => n in extra && error.message.toLowerCase().includes(n)) : undefined;
      if (!name) throw error;
      delete extra[name];
      refused.add(name);
      refusedImageOptions.set(model, refused);
    }
  }
  const first = ((json.data ?? []) as Row[])[0];
  if (typeof first?.b64_json === "string" && first.b64_json) {
    const bytes = new Uint8Array(Buffer.from(first.b64_json, "base64"));
    if (bytes.byteLength > IMAGE_MAX_BYTES) throw new AiError("The picture was too large.");
    return { bytes, usage: json.usage };
  }
  // Some models answer with an address to fetch the picture from, for a short while.
  if (typeof first?.url === "string" && first.url.startsWith("https://")) {
    let response: Response;
    try {
      response = await fetch(first.url, { signal: AbortSignal.timeout(30_000), cache: "no-store" });
    } catch {
      throw new AiError("The picture could not be fetched from the provider.");
    }
    if (!response.ok) throw new AiError(`The picture could not be fetched from the provider (${response.status}).`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > IMAGE_MAX_BYTES) throw new AiError("The picture was empty or too large.");
    return { bytes, usage: json.usage };
  }
  throw new AiError("The provider's answer held no picture.");
}

/**
 * A library picture changed by the connection's edit model (D349), through the OpenAI-compatible `/images/edits` (multipart: the picture and the
 * description of the change): the new picture's bytes. The picture given is always the site's own file, read from Storage by the caller, never an
 * address. Metered like a made picture (`per_image`), under the connection's feature (`picture_edit`).
 */
export async function editImage(
  connection: AiConnection,
  picture: { bytes: Uint8Array; contentType: string },
  prompt: string,
  options: { transparent?: boolean; timeoutMs?: number } = {},
): Promise<{ bytes: Uint8Array }> {
  const image = connection.image;
  if (!image?.editModel) throw new AiError("No model that edits pictures is set.");
  const model = image.editModel;
  const timeoutMs = options.timeoutMs ?? 150_000;
  return metered(connection, { kind: "image", provider: image.provider, model }, async () => {
    const form = new FormData();
    form.set("model", model);
    form.set("prompt", prompt.slice(0, 4000));
    form.set("n", "1");
    // A background taken away is see-through only when asked for so (D413): OpenAI's gpt-image models take it as a setting, as a PNG;
    // the words in the prompt alone give a white background. Other models are sent only what every edit endpoint takes.
    if (options.transparent && isGptImage(model)) {
      form.set("background", "transparent");
      form.set("output_format", "png");
    }
    const extension = picture.contentType.split("/")[1] ?? "png";
    form.set("image", new Blob([new Uint8Array(picture.bytes)], { type: picture.contentType }), `picture.${extension}`);
    const response = await send({ ...connection, provider: image.provider, apiUrl: image.apiUrl, apiKey: image.apiKey }, "/images/edits", form, timeoutMs);
    let json: Row;
    try {
      json = (await response.json()) as Row;
    } catch {
      throw new AiError("The provider's answer could not be read.");
    }
    const first = ((json.data ?? []) as Row[])[0];
    if (typeof first?.b64_json !== "string" || !first.b64_json) throw new AiError("The provider's answer held no picture.");
    const bytes = new Uint8Array(Buffer.from(first.b64_json, "base64"));
    if (bytes.byteLength === 0 || bytes.byteLength > IMAGE_MAX_BYTES) throw new AiError("The picture was empty or too large.");
    return { value: { bytes }, amounts: { images: 1, ...(readTokens(json.usage) ?? {}) } };
  });
}

/** A request whose answer is not JSON (audio) or whose body is a form (a recording). */
async function send(
  connection: Pick<AiConnection, "apiUrl" | "apiKey"> & { provider?: AiProviderId; source?: AiConnection["source"] },
  path: string,
  body: FormData | string,
  timeoutMs: number,
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`${connection.apiUrl}${path}`, {
      method: "POST",
      headers: { authorization: `Bearer ${connection.apiKey}`, ...(typeof body === "string" ? { "content-type": "application/json" } : {}) },
      body,
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === "TimeoutError";
    throw new AiError(timedOut ? `No answer within ${timeoutMs / 1000} seconds.` : "The provider could not be reached.");
  }
  if (!response.ok) {
    const text = await response.text();
    let message = text.slice(0, 200);
    try {
      const error = (JSON.parse(text) as Row).error as Row | string | undefined;
      message = typeof error === "string" ? error : typeof error?.message === "string" ? error.message : message;
    } catch {
      // Not JSON: the start of the text says enough.
    }
    const refused = message || `The provider answered ${response.status}.`;
    throw connection.provider ? providerRefusal(connection.provider, refused, response.status, connection.source) : new AiError(refused, response.status);
  }
  return response;
}

// Testing from the admin -------------------------------------------------

/** `status` is the provider's HTTP status when it refused (a 401, 429…), null when it was not reached or answered nothing usable. */
export type AiTestPart = { ok: boolean; message: string; status?: number | null };
export type AiTest = { embedding: AiTestPart | null; text: AiTestPart | null; works?: AiTestPart[] };

/** Texts to compare: a query, a product it should find, and one it should not. */
const PROBE = ["kopp til kaffe", "Keramikkopp i steingods, tåler oppvaskmaskin", "Sykkelhjelm med lys, str. M"];

const where = (region: string | null) => (region ? ` Ran in: ${region.toUpperCase()}.` : "");
const failed = (error: unknown) =>
  error instanceof AiError
    ? `${error.status ? `${error.status}: ` : ""}${error.message}`
    : "Something went wrong. Try again.";

/**
 * Tries both models with the saved settings. The embedding test also
 * shows how similar a matching and a non-matching product come out, which
 * is where the similarity limit belongs: between the two.
 */
export async function testAi(connection: AiConnection): Promise<AiTest> {
  const [embedding, text] = await Promise.all([
    connection.embeddingModel
      ? (async (): Promise<AiTestPart> => {
          const started = Date.now();
          try {
            const { vectors, region } = await embedTexts(connection, PROBE);
            const match = cosineSimilarity(vectors[0], vectors[1]);
            const other = cosineSimilarity(vectors[0], vectors[2]);
            return {
              ok: true,
              message:
                `${connection.embeddingModel} answered in ${Date.now() - started} ms with ${vectors[0].length} numbers per text.` +
                ` A matching product scored ${match.toFixed(2)}, an unrelated one ${other.toFixed(2)}` +
                ` (limit ${connection.minSimilarity.toFixed(2)}).${where(region)}`,
            };
          } catch (error) {
            return { ok: false, message: `${connection.embeddingModel}: ${failed(error)}` };
          }
        })()
      : null,
    connection.textModel ? textPart(connection, "") : null,
  ]);
  // Each type of text work with a model of its own (D959), tried as its features call it.
  const works = await Promise.all(AI_WORKS.filter((work) => connection.workRoutes?.[work]).map((work) => textPart(forWork(connection, work), `${WORK_NAMES[work]}: `)));
  return { embedding, text, works };
}

/** The words for each type of text work in a test's line. */
const WORK_NAMES: Record<AiWork, string> = { conversation: "Conversations", background: "Background work", quick: "Quick reads" };

/** One text model tried: how long it took and what it said, or how it failed. */
async function textPart(connection: AiConnection, label: string): Promise<AiTestPart> {
  const started = Date.now();
  try {
    const reply = await completeText(connection, [{ role: "user", content: "Reply with the single word OK." }], { maxTokens: 20 });
    return {
      ok: true,
      message: `${label}${connection.textModel} answered in ${Date.now() - started} ms: “${reply.text.trim().slice(0, 40)}”.${where(reply.region)}`,
    };
  } catch (error) {
    return { ok: false, message: `${label}${connection.textModel}: ${failed(error)}`, status: error instanceof AiError ? error.status : null };
  }
}

/** The saved settings of Kaizen (null) or a store, ready to test; null when none can be used. */
export async function ownConnection(storeId: string | null): Promise<AiConnection | null> {
  const [row] = await db().execute<Row>(sql`select * from commerce.ai_providers where ${owned(storeId)}`);
  const connection = row ? toConnection(row, storeId ? "store" : "platform") : null;
  return connection && { ...connection, usage: { storeId, feature: "ai_test", accountId: null } };
}
