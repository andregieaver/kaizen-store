import { randomBytes } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { aiFormValues } from "@/lib/ai-provider";

type Row = Record<string, unknown>;

vi.mock("server-only", () => ({}));
process.env.SETTINGS_ENCRYPTION_KEY ??= randomBytes(32).toString("base64");

const ai = await import("./ai");

const run = Date.now().toString(36);
let storeId: string;
let accountId: string;

/** The settings form as an owner fills it in. */
function form(values: Record<string, string | boolean>): ReturnType<typeof aiFormValues> {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) {
    if (value === true) data.set(name, "on");
    else if (value !== false) data.set(name, value);
  }
  return aiFormValues(data);
}

const claude = { provider: "anthropic", apiKey: "sk-ant-main-0001", textModel: "claude-haiku-5-5", minSimilarity: "0.3", enabled: true };
const save = (values: Record<string, string | boolean>) => ai.saveAiSettings(accountId, storeId, form(values));
const row = async () => (await db().execute<Row>(sql`select * from commerce.ai_providers where store_id = ${storeId}::uuid`))[0];

beforeAll(async () => {
  const [request] = await db().execute<Row>(sql`
    insert into commerce.access_requests (email, name, store_name)
    values (${`ai-routes-${run}@example.com`}, 'Test', 'Test') returning id
  `);
  const [store] = await db().execute<Row>(sql`
    select commerce.approve_access_request(${String(request.id)}::uuid, ${`ai-routes-${run}`}, 'Test', null) as id
  `);
  storeId = String(store.id);
  const [account] = await db().execute<Row>(sql`select id from commerce.accounts where email = ${`ai-routes-${run}@example.com`}`);
  accountId = String(account.id);
});

afterEach(() => vi.unstubAllGlobals());

afterAll(async () => {
  await ai.removeAiSettings(accountId, storeId);
  await closeDb();
});

describe("each kind of work from its own provider (D959)", () => {
  it("lets Claude write while search by meaning and the voice come from OpenAI, the key pasted once", async () => {
    const saved = await save({
      ...claude,
      searchProvider: "openai",
      searchApiKey: "sk-openai-search-1",
      embeddingModel: "text-embedding-3-small",
      voiceProvider: "openai",
      transcriptionModel: "gpt-4o-mini-transcribe",
      speechModel: "gpt-4o-mini-tts",
      speechVoice: "alloy",
    });
    expect(saved).toEqual({ ok: true });
    expect(await ai.getAiSettings(storeId)).toMatchObject({
      provider: "anthropic",
      searchProvider: "openai",
      searchApiKeyHint: "…ch-1",
      voiceProvider: "openai",
      // The voice shares search's key and keeps no copy of it.
      voiceApiKeyHint: null,
    });
    // Kept encrypted, never as pasted.
    expect(JSON.stringify((await row()).routes)).not.toContain("sk-openai-search-1");

    const connection = await ai.aiFor(storeId, { feature: "chat_agent" });
    expect(connection).toMatchObject({ provider: "anthropic", apiKey: "sk-ant-main-0001", textModel: "claude-haiku-5-5" });
    expect(connection?.search).toEqual({ provider: "openai", apiUrl: "https://api.openai.com/v1", apiKey: "sk-openai-search-1" });
    expect(connection?.voice).toEqual(connection?.search);
    // Vectors are named by the provider that makes them.
    expect(connection?.space).toBe("api.openai.com/v1|text-embedding-3-small");
    expect(ai.abilitiesOf(connection)).toMatchObject({ text: true, embeds: true, hear: true, speak: true });

    // An empty key on the next save keeps it.
    expect(await save({ ...claude, apiKey: "", searchProvider: "openai", embeddingModel: "text-embedding-3-small" })).toEqual({ ok: true });
    expect((await ai.aiFor(storeId))?.search?.apiKey).toBe("sk-openai-search-1");
  });

  it("gives each type of text work its model, from its own provider with a key shared or the main one", async () => {
    const saved = await save({
      provider: "openai",
      apiKey: "sk-openai-main-2",
      textModel: "gpt-5-mini",
      visionModel: "gpt-5-mini",
      embeddingModel: "text-embedding-3-small",
      minSimilarity: "0.3",
      enabled: true,
      conversationProvider: "anthropic",
      conversationModel: "claude-sonnet-5-5",
      conversationApiKey: "sk-ant-talk-3333",
      backgroundModel: "gpt-5",
      quickProvider: "anthropic",
      quickModel: "claude-haiku-5-5",
    });
    expect(saved).toEqual({ ok: true });
    expect((await ai.getAiSettings(storeId))?.works).toEqual({
      conversation: { provider: "anthropic", model: "claude-sonnet-5-5", apiKeyHint: "…3333" },
      background: { provider: null, model: "gpt-5", apiKeyHint: null },
      quick: { provider: "anthropic", model: "claude-haiku-5-5", apiKeyHint: null },
    });

    const chat = await ai.aiFor(storeId, { feature: "chat_agent" });
    expect(chat).toMatchObject({ provider: "anthropic", apiUrl: "https://api.anthropic.com", apiKey: "sk-ant-talk-3333", textModel: "claude-sonnet-5-5", work: "conversation" });
    expect(await ai.aiFor(storeId, { feature: "autopilot" })).toMatchObject({ provider: "openai", apiKey: "sk-openai-main-2", textModel: "gpt-5", work: "background" });
    expect(await ai.aiFor(storeId, { feature: "search" })).toMatchObject({ provider: "anthropic", apiKey: "sk-ant-talk-3333", textModel: "claude-haiku-5-5" });
    expect(await ai.aiFor(storeId, { feature: "embeddings" })).toMatchObject({ provider: "openai", textModel: "gpt-5-mini", work: null });
    // Pictures are looked at by the main provider's vision model, whatever the chat writes with.
    expect(ai.seeing(chat)).toMatchObject({ provider: "openai", apiKey: "sk-openai-main-2", textModel: "gpt-5-mini" });

    // The chat's words go to Claude, through Anthropic's own API.
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        calls.push(String(url));
        return new Response(
          JSON.stringify({ content: [{ type: "text", text: "Hei" }], stop_reason: "end_turn", usage: { input_tokens: 5, output_tokens: 1 } }),
          { status: 200 },
        );
      }),
    );
    expect((await ai.completeText(chat as NonNullable<typeof chat>, [{ role: "user", content: "Hei" }])).text).toBe("Hei");
    expect(calls).toEqual(["https://api.anthropic.com/v1/messages"]);
  });

  it("changes a shared key in one place for every part that uses it, pictures too", async () => {
    const mix = { ...claude, apiKey: "", searchProvider: "openai", embeddingModel: "text-embedding-3-small", voiceProvider: "openai", speechModel: "gpt-4o-mini-tts", speechVoice: "alloy", quickProvider: "openai", quickModel: "gpt-5-nano", imageProvider: "openai", imageModel: "gpt-image-1" };
    expect(await save({ ...mix, apiKey: claude.apiKey, searchApiKey: "sk-openai-first-6666" })).toEqual({ ok: true });
    const kept = await row();
    expect(kept).toMatchObject({ image_provider: "openai", image_api_key_encrypted: null, image_api_key_hint: null });
    expect((await ai.aiFor(storeId))?.image?.apiKey).toBe("sk-openai-first-6666");

    expect(await save({ ...mix, searchApiKey: "sk-openai-later-7777" })).toEqual({ ok: true });
    const connection = await ai.aiFor(storeId);
    expect([connection?.search?.apiKey, connection?.voice?.apiKey, connection?.image?.apiKey, connection?.workRoutes?.quick?.apiKey]).toEqual(Array(4).fill("sk-openai-later-7777"));
    expect(connection?.apiKey).toBe("sk-ant-main-0001");
  });

  it("keeps a part's own key, and asks for a key no part has", async () => {
    // Pictures paid from a key of their own, as the platform's are.
    expect(
      await save({ provider: "openai", apiKey: "sk-openai-main-4", textModel: "gpt-5-mini", minSimilarity: "0.3", enabled: true, imageProvider: "openai", imageApiKey: "sk-pictures-5555", imageModel: "gpt-image-1" }),
    ).toEqual({ ok: true });
    expect(await save({ provider: "openai", apiKey: "", textModel: "gpt-5-mini", minSimilarity: "0.3", enabled: true, imageProvider: "openai", imageModel: "gpt-image-1", voiceProvider: "openai", speechModel: "gpt-4o-mini-tts", speechVoice: "alloy" })).toEqual({ ok: true });
    const connection = await ai.aiFor(storeId);
    expect(connection?.image?.apiKey).toBe("sk-pictures-5555");
    // The voice named the main provider: it uses the main key, not the pictures'.
    expect(connection?.voice?.apiKey).toBe("sk-openai-main-4");

    const missing = await save({ provider: "openai", apiKey: "", textModel: "gpt-5-mini", minSimilarity: "0.3", enabled: true, searchProvider: "mistral", embeddingModel: "mistral-embed" });
    expect(missing).toEqual({ ok: false, problems: ["Paste an API key for search by meaning from Mistral AI."] });
  });
});
