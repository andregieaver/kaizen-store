import "server-only";

import { sql } from "drizzle-orm";
import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";

import { db, readDb } from "@/db/client";
import {
  apiBaseUrl,
  checkBaseUrl,
  embeddingSpace,
  isGptImage,
  keyHint,
  pictureEditModel,
  providerInfo,
  type AiProviderId,
  type ImageQuality,
} from "@/lib/ai-provider";
import { aiProviderInput } from "@/lib/ai-provider-schema";
import { estimateTokens, readTokens, type AiKind, type AiFeature, type UsageAmounts } from "@/lib/ai-usage";
import { cosineSimilarity } from "@/lib/vectors";
import { toolData } from "@/lib/prompt-safety";
import { decryptSecret, encryptSecret } from "@/lib/secret-box";
import { pgTextArray } from "./pg-arrays";

import { limitFor, usageNow } from "./limits";
import { recordUsage, type UsageContext } from "./ai-usage";
import { audit } from "./auth";
import { encryptionKey } from "./encryption-key";
import { refreshTag } from "./refresh";
import { owned } from "./owned";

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
  enabled: boolean;
  updatedAt: string;
};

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
    enabled: Boolean(row.enabled),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  };
}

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
  const space = settings.embeddingModel ? embeddingSpace(settings.provider, settings.baseUrl, settings.embeddingModel) : null;
  return {
    ...settings,
    source,
    apiUrl,
    apiKey,
    space,
    image: imageConnection(row, settings, { apiUrl, apiKey }, key),
    live: liveConnection(row, settings, { apiUrl, apiKey }, key),
  };
}

/** Where the row's live voice calls go: its own provider, or the other it names with that one's key; null without a model. */
function liveConnection(row: Row, settings: AiSettings, own: { apiUrl: string; apiKey: string }, key: Buffer): LiveConnection | null {
  if (!settings.liveModel) return null;
  const voice = settings.liveVoice;
  if (!settings.liveProvider) return { provider: settings.provider, ...own, model: settings.liveModel, voice };
  const apiUrl = apiBaseUrl(settings.liveProvider, settings.liveBaseUrl);
  if (!apiUrl || !row.live_api_key_encrypted) return null;
  try {
    const apiKey = decryptSecret(String(row.live_api_key_encrypted), key);
    return { provider: settings.liveProvider, apiUrl, apiKey, model: settings.liveModel, voice };
  } catch {
    return null;
  }
}

/** Where the row's pictures are made: its own provider, or the other one it names with that one's key; null without a model. */
function imageConnection(row: Row, settings: AiSettings, own: { apiUrl: string; apiKey: string }, key: Buffer): ImageConnection | null {
  if (!settings.imageModel) return null;
  const quality = settings.imageQuality;
  // The edit model chosen, else the picture model where it edits too (`pictureEditModel()`).
  const editModel = pictureEditModel(settings.imageProvider ?? settings.provider, settings.imageModel, settings.imageEditModel);
  if (!settings.imageProvider) return { provider: settings.provider, ...own, model: settings.imageModel, quality, editModel };
  const apiUrl = apiBaseUrl(settings.imageProvider, settings.imageBaseUrl);
  if (!apiUrl || !row.image_api_key_encrypted) return null;
  try {
    const apiKey = decryptSecret(String(row.image_api_key_encrypted), key);
    return { provider: settings.imageProvider, apiUrl, apiKey, model: settings.imageModel, quality, editModel };
  } catch {
    return null;
  }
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
    // Every call made with it is recorded for the store it was asked for (D106), whichever key pays.
    return { ...connection, usage: { storeId, feature: tag.feature, accountId: tag.accountId ?? null } };
  }
  return null;
}

/**
 * The connection to use for anything that looks at a picture (D163): the same provider and key, with the vision model as its text model;
 * the text model itself when no vision model is set, and null when there is neither. Every call that sends a picture goes through this,
 * so a quick text model for searches and a model that sees pictures for pages can be different.
 */
export function seeing(connection: AiConnection | null): AiConnection | null {
  const model = connection ? (connection.visionModel ?? connection.textModel) : null;
  return connection && model ? { ...connection, textModel: model } : null;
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
    hear: Boolean(c?.transcriptionModel),
    speak: canSpeak(c),
    speech: Boolean(c?.speechModel && c?.speechVoice),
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
  const existing = await getAiSettings(storeId);
  const sameEndpoint = existing && existing.provider === input.provider && existing.baseUrl === baseUrl;
  let encrypted: string | null = null;
  let hint: string | null = null;
  if (input.apiKey) {
    const key = encryptionKey();
    if (!key) return { ok: false, problems: ["Kaizena Flow cannot keep the key safe right now, so it was not saved. Try again later."] };
    encrypted = encryptSecret(input.apiKey, key);
    hint = keyHint(input.apiKey);
  } else if (!sameEndpoint) {
    return { ok: false, problems: [`Paste an API key for ${providerInfo(input.provider).name}.`] };
  }
  // Pictures from another provider (D92) take its own key, kept as the other: a new one replaces it; left empty, it stays while the provider does.
  const imageBaseUrl = input.imageProvider === "custom" ? (checkBaseUrl(input.imageBaseUrl) as { ok: true; url: string }).url : null;
  let imageEncrypted: string | null = null;
  let imageHint: string | null = null;
  if (input.imageProvider && input.imageApiKey) {
    const key = encryptionKey();
    if (!key) return { ok: false, problems: ["Kaizena Flow cannot keep the key safe right now, so it was not saved. Try again later."] };
    imageEncrypted = encryptSecret(input.imageApiKey, key);
    imageHint = keyHint(input.imageApiKey);
  } else if (input.imageProvider && !(existing?.imageProvider === input.imageProvider && existing.imageBaseUrl === imageBaseUrl)) {
    return { ok: false, problems: [`Paste an API key for pictures from ${providerInfo(input.imageProvider).name}.`] };
  }
  // Live voice from another provider (D105), kept the same way.
  const liveBaseUrl = input.liveProvider === "custom" ? (checkBaseUrl(input.liveBaseUrl) as { ok: true; url: string }).url : null;
  let liveEncrypted: string | null = null;
  let liveHint: string | null = null;
  if (input.liveProvider && input.liveApiKey) {
    const key = encryptionKey();
    if (!key) return { ok: false, problems: ["Kaizena Flow cannot keep the key safe right now, so it was not saved. Try again later."] };
    liveEncrypted = encryptSecret(input.liveApiKey, key);
    liveHint = keyHint(input.liveApiKey);
  } else if (input.liveProvider && !(existing?.liveProvider === input.liveProvider && existing.liveBaseUrl === liveBaseUrl)) {
    return { ok: false, problems: [`Paste an API key for the live voice from ${providerInfo(input.liveProvider).name}.`] };
  }

  await db().execute(sql`
    insert into commerce.ai_providers (
      store_id, provider, base_url, api_key_encrypted, api_key_hint, embedding_model, text_model, vision_model,
      transcription_model, speech_model, speech_voice,
      image_model, image_provider, image_base_url, image_api_key_encrypted, image_api_key_hint, image_quality, image_edit_model,
      live_model, live_voice, live_provider, live_base_url, live_api_key_encrypted, live_api_key_hint,
      min_similarity, embedding_eu_only, text_eu_only, zero_data_retention, fallback_models, enabled, updated_by
    ) values (
      ${storeId}::uuid, ${input.provider}, ${baseUrl}, ${encrypted ?? ""}, ${hint ?? ""}, ${input.embeddingModel}, ${input.textModel}, ${input.visionModel},
      ${input.transcriptionModel}, ${input.speechModel}, ${input.speechVoice},
      ${input.imageModel}, ${input.imageProvider}, ${imageBaseUrl},
      -- A kept key is carried into the row itself: the row's checks see it before the update does.
      case when ${input.imageProvider}::text is not null then coalesce(${imageEncrypted}::text, (select p.image_api_key_encrypted from commerce.ai_providers p where ${owned(storeId, sql`p.store_id`)})) end,
      case when ${input.imageProvider}::text is not null then coalesce(${imageHint}::text, (select p.image_api_key_hint from commerce.ai_providers p where ${owned(storeId, sql`p.store_id`)})) end,
      ${input.imageQuality}, ${input.imageEditModel},
      ${input.liveModel}, ${input.liveVoice}, ${input.liveProvider}, ${liveBaseUrl},
      case when ${input.liveProvider}::text is not null then coalesce(${liveEncrypted}::text, (select p.live_api_key_encrypted from commerce.ai_providers p where ${owned(storeId, sql`p.store_id`)})) end,
      case when ${input.liveProvider}::text is not null then coalesce(${liveHint}::text, (select p.live_api_key_hint from commerce.ai_providers p where ${owned(storeId, sql`p.store_id`)})) end,
      ${input.minSimilarity}, ${input.embeddingEuOnly}, ${input.textEuOnly}, ${input.zeroDataRetention}, ${pgTextArray(input.fallbackModels)}::text[], ${input.enabled}, ${accountId}::uuid
    )
    on conflict (store_id) do update set
      provider = excluded.provider, base_url = excluded.base_url,
      api_key_encrypted = coalesce(nullif(excluded.api_key_encrypted, ''), ai_providers.api_key_encrypted),
      api_key_hint = coalesce(nullif(excluded.api_key_hint, ''), ai_providers.api_key_hint),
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
      enabled = excluded.enabled, updated_at = now(), updated_by = excluded.updated_by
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
    newKey: Boolean(encrypted),
    newImageKey: Boolean(imageEncrypted),
    liveModel: input.liveModel,
    liveVoice: input.liveVoice,
    liveProvider: input.liveProvider,
    liveBaseUrl,
    newLiveKey: Boolean(liveEncrypted),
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

/** A provider did not answer as asked; `status` is its HTTP status, when there was one. */
export class AiError extends Error {
  constructor(
    message: string,
    readonly status: number | null = null,
  ) {
    super(message);
    this.name = "AiError";
  }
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
function gatewayOptions(connection: AiConnection, euOnly: boolean, withFallback = false): Record<string, unknown> {
  if (!providerInfo(connection.provider).gateway) return {};
  const gateway: Record<string, unknown> = {};
  if (euOnly) gateway.inferenceRegion = EU;
  if (connection.zeroDataRetention) gateway.zeroDataRetention = true;
  // Text calls only (F1): when the text model fails the gateway tries these in order, within the same region and retention rules.
  if (withFallback && (connection.fallbackModels?.length ?? 0) > 0) gateway.models = connection.fallbackModels;
  return Object.keys(gateway).length > 0 ? { providerOptions: { gateway } } : {};
}

async function post(
  connection: Pick<AiConnection, "apiUrl" | "apiKey" | "provider">,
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
    throw new AiError(message || `The provider answered ${response.status}.`, response.status);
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
  if (connection.provider === "anthropic") throw new AiError("Anthropic makes no embedding model: search by meaning needs another provider.");
  return metered(connection, { kind: "embedding", provider: connection.provider, model }, async () => {
    const json = await post(connection, "/embeddings", { model, input: texts, ...gatewayOptions(connection, connection.embeddingEuOnly) }, timeoutMs);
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

/** Tool answers framed as data (`toolData()`), as every round sends them (and as the agents' safety eval tests them). */
const framed = (messages: ToolChatMessage[]): ToolChatMessage[] => messages.map((m) => (m.role === "tool" ? { ...m, content: toolData(m.content) } : m));

/** A round of Claude's with tools as `chatWithTools()` answers one, with its tokens. */
function claudeStep(
  answer: { text: string; toolCalls: ToolCall[]; usage: unknown },
  messages: ToolChatMessage[],
  tools: ToolDefinition[],
): Metered<{ content: string | null; toolCalls: ToolCall[] }> {
  const content = answer.text.trim() ? answer.text : null;
  return {
    value: { content, toolCalls: answer.toolCalls },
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

/** A tool the model may call: its name, what it does, and its arguments as JSON Schema. */
export type ToolDefinition = { name: string; description: string; parameters: Record<string, unknown> };

/** The output limit of a round with tools when the caller gives none: `chatWithTools()`'s and `streamWithTools()`'s (bloat review step 1.19). */
export const CHAT_TOOLS_MAX_TOKENS = 800;
export const STREAM_TOOLS_MAX_TOKENS = 1200;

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
    const answer = await (await claude()).askClaude(connection, framed(messages), tools, { maxTokens: limit, timeoutMs: options.timeoutMs ?? 30_000 });
    return claudeStep(answer, messages, tools);
  }
  const json = await post(
    connection,
    "/chat/completions",
    {
      model: connection.textModel,
      messages: messages.map((m) => (m.role === "tool" ? { ...m, content: toolData(m.content) } : m)),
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
    timeoutMs?: number;
    signal?: AbortSignal;
    onTokens?: (tokens: number) => void;
    /** The round's tokens as usage records them, once per call (bloat review step 1.19): the turn's round log reads them. */
    onUsage?: (usage: { inputTokens: number; outputTokens: number; cachedInputTokens: number }) => void;
    /** What the answer adds to its usage row's context, worked out from the answer once it is whole. */
    usageOf?: (answer: { content: string | null; toolCalls: ToolCall[] }) => Pick<UsageContext, "loadedTools">;
  } = {},
): Promise<{ content: string | null; toolCalls: ToolCall[] }> {
  const textModel = connection.textModel;
  if (!textModel) throw new AiError("No text model is set.");
  return metered(connection, { kind: "text", provider: connection.provider, model: textModel }, async () => {
    const answer = await streamWithToolsOnce(connection, messages, tools, onText, options);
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
): Promise<Metered<{ content: string | null; toolCalls: ToolCall[] }>> {
  const limit = options.maxTokens ?? STREAM_TOOLS_MAX_TOKENS;
  if (connection.provider === "anthropic") {
    const answer = await (await claude()).askClaude(connection, framed(messages), tools, {
      maxTokens: limit,
      timeoutMs: options.timeoutMs ?? 60_000,
      signal: options.signal,
      onText,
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
        messages: messages.map((m) => (m.role === "tool" ? { ...m, content: toolData(m.content) } : m)),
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
    throw new AiError(message || `The provider answered ${response.status}.`, response.status);
  }
  let content = "";
  const calls = new Map<number, { id: string; name: string; args: string }>();
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let usage: unknown = null;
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
      const delta = (((chunk.choices ?? []) as Row[])[0]?.delta ?? {}) as Row;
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
  if (!text && toolCalls.length === 0) throw new AiError("The provider's answer held no text.");
  return {
    value: { content: text, toolCalls },
    ...tokensOrEstimate(usage, wordsIn(messages) + JSON.stringify(tools).length, content.length + toolCalls.reduce((n, c) => n + c.function.arguments.length, 0)),
  };
}

/** Whether the connection can hear and speak: both voice models and a voice are set. */
export const canSpeak = (connection: AiConnection | null): connection is AiConnection =>
  Boolean(connection?.transcriptionModel && connection.speechModel && connection.speechVoice);

/** What a visitor said, written down by the connection's speech-to-text model. */
export async function transcribeAudio(connection: AiConnection, audio: Blob, fileName: string, language: string | null): Promise<string> {
  const model = connection.transcriptionModel;
  if (!model) throw new AiError("No speech-to-text model is set.");
  return metered(connection, { kind: "transcription", provider: connection.provider, model }, async () => {
    const form = new FormData();
    form.set("model", model);
    form.set("file", audio, fileName);
    form.set("response_format", "json");
    if (language) form.set("language", language);
    const response = await send(connection, "/audio/transcriptions", form, 30_000);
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
  return metered(connection, { kind: "speech", provider: connection.provider, model }, async () => {
    const response = await send(connection, "/audio/speech", JSON.stringify({ model, voice, input: text, response_format: "mp3" }), 30_000);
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
    const response = await send({ ...connection, apiUrl: image.apiUrl, apiKey: image.apiKey }, "/images/edits", form, timeoutMs);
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
async function send(connection: AiConnection, path: string, body: FormData | string, timeoutMs: number): Promise<Response> {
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
    throw new AiError(message || `The provider answered ${response.status}.`, response.status);
  }
  return response;
}

// Testing from the admin -------------------------------------------------

/** `status` is the provider's HTTP status when it refused (a 401, 429…), null when it was not reached or answered nothing usable. */
export type AiTestPart = { ok: boolean; message: string; status?: number | null };
export type AiTest = { embedding: AiTestPart | null; text: AiTestPart | null };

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
    connection.textModel
      ? (async (): Promise<AiTestPart> => {
          const started = Date.now();
          try {
            const reply = await completeText(connection, [{ role: "user", content: "Reply with the single word OK." }], {
              maxTokens: 20,
            });
            return {
              ok: true,
              message: `${connection.textModel} answered in ${Date.now() - started} ms: “${reply.text.trim().slice(0, 40)}”.${where(reply.region)}`,
            };
          } catch (error) {
            return { ok: false, message: `${connection.textModel}: ${failed(error)}`, status: error instanceof AiError ? error.status : null };
          }
        })()
      : null,
  ]);
  return { embedding, text };
}

/** The saved settings of Kaizen (null) or a store, ready to test; null when none can be used. */
export async function ownConnection(storeId: string | null): Promise<AiConnection | null> {
  const [row] = await db().execute<Row>(sql`select * from commerce.ai_providers where ${owned(storeId)}`);
  const connection = row ? toConnection(row, storeId ? "store" : "platform") : null;
  return connection && { ...connection, usage: { storeId, feature: "ai_test", accountId: null } };
}
