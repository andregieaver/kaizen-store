import { afterEach, describe, expect, it, vi } from "vitest";

import { AI_FEATURES, AI_WORK_OF } from "@/lib/ai-usage";
import { keySources } from "@/lib/ai-provider";
import { aiProviderInput } from "@/lib/ai-provider-schema";

import type { AiConnection } from "./ai";

vi.mock("server-only", () => ({}));

const ai = await import("./ai");

type Row = Record<string, unknown>;

const anthropic = { provider: "anthropic" as const, apiUrl: "https://api.anthropic.com", apiKey: "sk-ant-main" };
const openai = { provider: "openai" as const, apiUrl: "https://api.openai.com/v1", apiKey: "sk-openai" };

/** A connection as `aiFor()` makes one for Claude writing, OpenAI searching and speaking, and a quick model of OpenAI's for searches. */
function mixed(): AiConnection {
  return {
    storeId: null,
    baseUrl: null,
    apiKeyHint: "…main",
    embeddingModel: "text-embedding-3-small",
    textModel: "claude-sonnet-5-5",
    visionModel: "claude-opus-5-5",
    transcriptionModel: "gpt-4o-mini-transcribe",
    speechModel: "gpt-4o-mini-tts",
    speechVoice: "alloy",
    imageModel: null,
    imageProvider: null,
    imageBaseUrl: null,
    imageApiKeyHint: null,
    imageQuality: null,
    imageEditModel: null,
    liveModel: null,
    liveVoice: null,
    liveProvider: null,
    liveBaseUrl: null,
    liveApiKeyHint: null,
    minSimilarity: 0.3,
    embeddingEuOnly: false,
    textEuOnly: false,
    zeroDataRetention: false,
    fallbackModels: [],
    searchProvider: "openai",
    searchApiKeyHint: "…enai",
    voiceProvider: "openai",
    voiceApiKeyHint: "…enai",
    works: { quick: { provider: "openai", model: "gpt-5-nano", apiKeyHint: "…enai" }, background: { provider: null, model: "claude-opus-5-5", apiKeyHint: null } },
    enabled: true,
    updatedAt: new Date(0).toISOString(),
    source: "platform",
    ...anthropic,
    space: "api.openai.com/v1|text-embedding-3-small",
    image: null,
    live: null,
    main: { ...anthropic, baseUrl: null, textModel: "claude-sonnet-5-5", fallbackModels: [] },
    search: openai,
    voice: openai,
    workRoutes: { quick: { ...openai, model: "gpt-5-nano" }, background: { ...anthropic, model: "claude-opus-5-5" } },
    work: null,
  };
}

/** Answers every request with `body` (JSON, or bytes for speech) and keeps where each went and with which key. */
function fake(body: unknown) {
  const calls: { url: string; auth: string | null }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push({ url: String(url), auth: new Headers(init.headers).get("authorization") });
      return new Response(body instanceof ArrayBuffer ? body : JSON.stringify(body), { status: 200 });
    }),
  );
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("each kind of work from its own provider (D959)", () => {
  it("places every feature in a type of text work, or none", () => {
    expect(Object.keys(AI_WORK_OF).sort()).toEqual(Object.keys(AI_FEATURES).sort());
    expect(AI_WORK_OF.chat_agent).toBe("conversation");
    expect(AI_WORK_OF.ai_manager).toBe("conversation");
    expect(AI_WORK_OF.autopilot).toBe("background");
    expect(AI_WORK_OF.search).toBe("quick");
    expect(AI_WORK_OF.embeddings).toBeNull();
  });

  it("gives a type of work its own model and provider, and the text model where it has none", () => {
    const quick = ai.forWork(mixed(), "quick");
    expect(quick).toMatchObject({ provider: "openai", apiUrl: openai.apiUrl, apiKey: openai.apiKey, textModel: "gpt-5-nano", work: "quick" });
    expect(ai.forWork(mixed(), "background")).toMatchObject({ provider: "anthropic", apiKey: anthropic.apiKey, textModel: "claude-opus-5-5" });
    expect(ai.forWork(mixed(), "conversation")).toMatchObject({ provider: "anthropic", textModel: "claude-sonnet-5-5", work: null });
    expect(ai.forWork(mixed(), null)).toMatchObject({ provider: "anthropic", textModel: "claude-sonnet-5-5" });
    // Search and the voice keep their own routes whatever the type.
    expect(quick.search).toEqual(openai);
    // The vision model stays the main provider's, whichever type's text model the connection carries.
    expect(ai.seeing(quick)).toMatchObject({ provider: "anthropic", apiKey: anthropic.apiKey, textModel: "claude-opus-5-5" });
  });

  it("sends search by meaning and the voice to their provider with its key, and text to the main one", async () => {
    const calls = fake({ data: [{ index: 0, embedding: [0.1, 0.2] }] });
    await ai.embedTexts(mixed(), ["mug"]);
    expect(calls).toEqual([{ url: "https://api.openai.com/v1/embeddings", auth: "Bearer sk-openai" }]);

    const spoken = fake(new ArrayBuffer(4));
    await ai.speakText(mixed(), "Hello");
    expect(spoken).toEqual([{ url: "https://api.openai.com/v1/audio/speech", auth: "Bearer sk-openai" }]);

    // A part whose provider has no key is off, never sent with another's.
    const keyless = { ...mixed(), voice: null };
    expect(ai.canSpeak(keyless)).toBe(false);
    expect(ai.abilitiesOf(keyless)).toMatchObject({ hear: false, speak: false, embeds: true, text: true });
    await expect(ai.speakText(keyless, "Hello")).rejects.toThrow(/no key/);
  });

  it("asks for a provider's key once: kept, the main one, one saved for another part, or the one pasted above", () => {
    const main = { provider: "anthropic" as const, baseUrl: null };
    const at = (provider: "openai" | "anthropic" | "gateway") => ({ provider, baseUrl: null });
    expect(
      keySources(main, [
        { slot: "search", at: at("gateway"), saved: null },
        { slot: "voice", at: at("openai"), saved: null },
        { slot: "image", at: at("openai"), saved: { ...at("openai"), hint: "…pics" } },
        { slot: "live", at: null, saved: null },
        { slot: "conversation", at: at("anthropic"), saved: null },
        { slot: "background", at: at("gateway"), saved: null },
        { slot: "quick", at: at("openai"), saved: { ...at("openai"), hint: "…fast" } },
      ]),
    ).toEqual({
      search: { kind: "paste" },
      voice: { kind: "shared", hint: "…pics" },
      image: { kind: "kept", hint: "…pics" },
      live: { kind: "none" },
      conversation: { kind: "main" },
      background: { kind: "above" },
      quick: { kind: "kept", hint: "…fast" },
    });
  });

  it("takes the same keys in the same order when saving", () => {
    const seal = (plain: string) => ({ encrypted: `sealed(${plain})`, hint: plain.slice(-4) });
    const keys = ai.partKeys(
      { provider: "anthropic", baseUrl: null },
      [
        { slot: "search", at: { provider: "openai", baseUrl: null }, pasted: "sk-new-openai" },
        { slot: "voice", at: { provider: "openai", baseUrl: null }, pasted: "" },
        { slot: "image", at: { provider: "openai", baseUrl: null }, pasted: "" },
        { slot: "conversation", at: { provider: "anthropic", baseUrl: null }, pasted: "" },
        { slot: "quick", at: { provider: "mistral", baseUrl: null }, pasted: "" },
      ],
      [{ slot: "image", provider: "openai", baseUrl: null, encrypted: "sealed(pictures)", hint: "ures" }],
      seal,
    );
    expect(keys).toEqual({
      search: { encrypted: "sealed(sk-new-openai)", hint: "enai" },
      // Shared, so no copy: a new key pasted where it is kept reaches it.
      voice: "shared",
      // A part's own saved key stays: the platform's pictures are paid from a key of their own.
      image: { encrypted: "sealed(pictures)", hint: "ures" },
      conversation: "main",
    });
    expect(keys.quick).toBeUndefined();
  });

  it("hands a key saved by a part that moved to another provider to the first part still on it", () => {
    const seal = (plain: string) => ({ encrypted: `sealed(${plain})`, hint: plain.slice(-4) });
    const parts = [
      { slot: "search" as const, at: { provider: "mistral" as const, baseUrl: null }, pasted: "sk-mistral" },
      { slot: "voice" as const, at: { provider: "openai" as const, baseUrl: null }, pasted: "" },
      { slot: "quick" as const, at: { provider: "openai" as const, baseUrl: null }, pasted: "" },
    ];
    expect(ai.partKeys({ provider: "anthropic", baseUrl: null }, parts, [{ slot: "search", provider: "openai", baseUrl: null, encrypted: "sealed(old)", hint: "…old" }], seal)).toEqual({
      search: { encrypted: "sealed(sk-mistral)", hint: "tral" },
      voice: { encrypted: "sealed(old)", hint: "…old" },
      quick: "shared",
    });
    // The form says the same before the save.
    expect(
      keySources({ provider: "anthropic", baseUrl: null }, [
        { slot: "search", at: { provider: "mistral", baseUrl: null }, saved: { provider: "openai", baseUrl: null, hint: "…old" } },
        { slot: "voice", at: { provider: "openai", baseUrl: null }, saved: null },
        { slot: "quick", at: { provider: "openai", baseUrl: null }, saved: null },
      ]),
    ).toEqual({ search: { kind: "paste" }, voice: { kind: "shared", hint: "…old" }, quick: { kind: "shared", hint: "…old" } });
  });

  it("checks where each part may come from", () => {
    const base = { provider: "anthropic", apiKey: "k", embeddingModel: "", textModel: "claude-haiku-5-5", minSimilarity: "0.3", embeddingEuOnly: false, textEuOnly: false, zeroDataRetention: false, enabled: true };
    const problems = (patch: Row) => {
      const parsed = aiProviderInput.safeParse({ ...base, ...patch });
      return parsed.success ? [] : parsed.error.issues.map((issue) => issue.message);
    };
    expect(problems({ searchProvider: "openai", embeddingModel: "text-embedding-3-small", voiceProvider: "openai", transcriptionModel: "gpt-4o-mini-transcribe" })).toEqual([]);
    // Claude alone still makes no vectors and has no voice.
    expect(problems({ embeddingModel: "text-embedding-3-small" })).toEqual([expect.stringMatching(/has no search model/)]);
    expect(problems({ voiceProvider: "anthropic", transcriptionModel: "x" })).toEqual(expect.arrayContaining([expect.stringMatching(/has no voice/)]));
    expect(problems({ searchProvider: "custom", embeddingModel: "m" })).toEqual([expect.stringMatching(/main provider/)]);
    expect(problems({ searchProvider: "openai" })).toEqual([expect.stringMatching(/Name the search model/)]);
    expect(problems({ quickProvider: "openai" })).toEqual([expect.stringMatching(/model for quick reads from OpenAI/)]);
    expect(problems({ backgroundModel: "claude-opus-5-5" })).toEqual([]);
  });
});
