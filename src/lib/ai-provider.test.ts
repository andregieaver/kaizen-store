import { describe, expect, it } from "vitest";

import { AI_PROVIDERS, aiFormValues, apiBaseUrl, checkBaseUrl, embeddingSpace, keyHint, isGptImage, outOfCredits, pictureEditModel, providerInfo } from "./ai-provider";
import { aiProviderInput } from "./ai-provider-schema";
import { cosineSimilarity } from "./vectors";

const valid = {
  provider: "gateway",
  baseUrl: "",
  apiKey: "vck_secret",
  embeddingModel: "mistral/mistral-embed",
  textModel: "",
  minSimilarity: "0.8",
  embeddingEuOnly: false,
  textEuOnly: true,
  zeroDataRetention: true,
  enabled: true,
};

describe("AI providers (D73)", () => {
  it("takes public https addresses only, for providers of the store's own", () => {
    expect(checkBaseUrl("https://api.example.com/v1/")).toEqual({ ok: true, url: "https://api.example.com/v1" });
    for (const bad of [
      "http://api.example.com/v1",
      "https://127.0.0.1/v1",
      "https://[::1]/v1",
      "https://localhost/v1",
      "https://metadata.internal/v1",
      "https://intranet/v1",
      "https://user:pw@api.example.com/v1",
      "https://api.example.com:8443/v1",
      "https://api.example.com/v1?key=1",
      "not a url",
    ]) {
      expect(checkBaseUrl(bad).ok, bad).toBe(false);
    }
  });

  it("knows the known providers' addresses, and names each model's vectors apart", () => {
    expect(apiBaseUrl("gateway", null)).toBe("https://ai-gateway.vercel.sh/v1");
    // OpenAI's EU data residency is its own address, and so its own vectors.
    expect(apiBaseUrl("openai_eu", null)).toBe("https://eu.api.openai.com/v1");
    expect(embeddingSpace("openai_eu", null, "text-embedding-3-small")).not.toBe(embeddingSpace("openai", null, "text-embedding-3-small"));
    expect(apiBaseUrl("custom", "https://llm.example.com/v1")).toBe("https://llm.example.com/v1");
    expect(embeddingSpace("gateway", null, "mistral/mistral-embed")).toBe("ai-gateway.vercel.sh/v1|mistral/mistral-embed");
    expect(embeddingSpace("gateway", null, "openai/text-embedding-3-small")).not.toBe(
      embeddingSpace("gateway", null, "mistral/mistral-embed"),
    );
    expect(keyHint(" sk-abcdef1234 ")).toBe("…1234");
  });

  it("checks the settings form", () => {
    expect(aiProviderInput.parse(valid)).toMatchObject({ embeddingModel: "mistral/mistral-embed", textModel: null, minSimilarity: 0.8 });
    const problems = (input: Record<string, unknown>) => {
      const result = aiProviderInput.safeParse({ ...valid, ...input });
      return result.success ? [] : result.error.issues.map((issue) => issue.message);
    };
    expect(problems({ provider: "acme" })).toEqual(["Choose a provider."]);
    expect(problems({ embeddingModel: "", textModel: "" })).toEqual(["Name at least one model."]);
    expect(problems({ embeddingModel: "mistral embed; drop" })[0]).toMatch(/letters, digits/);
    expect(problems({ minSimilarity: "1.5" })).toEqual(["The similarity is a number from 0 to 1."]);
    // The chat agent's voice (D81): off unless named, with names checked like models'.
    expect(aiProviderInput.parse(valid)).toMatchObject({ transcriptionModel: null, speechModel: null, speechVoice: null });
    expect(aiProviderInput.parse({ ...valid, transcriptionModel: "gpt-4o-mini-transcribe", speechModel: "gpt-4o-mini-tts", speechVoice: "alloy" })).toMatchObject({
      transcriptionModel: "gpt-4o-mini-transcribe",
      speechVoice: "alloy",
    });
    expect(problems({ speechVoice: "alloy; drop" })[0]).toMatch(/letters, digits/);
    expect(problems({ provider: "custom", baseUrl: "http://10.0.0.1/v1" })).toEqual(["The address must start with https://."]);
    expect(problems({ provider: "custom", baseUrl: "https://llm.example.com/v1" })).toEqual([]);
  });

  it("reads checkboxes from the form as on or off", () => {
    const form = new FormData();
    form.set("provider", "mistral");
    form.set("embeddingModel", "mistral-embed");
    form.set("textEuOnly", "on");
    expect(aiFormValues(form)).toMatchObject({ provider: "mistral", embeddingEuOnly: false, textEuOnly: true, enabled: false, minSimilarity: "0.3" });
  });

  it("measures how alike two vectors are", () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0);
    expect(cosineSimilarity([1, 2], [-1, -2])).toBeCloseTo(-1);
    expect(cosineSimilarity([1, 2], [1])).toBe(0);
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0);
  });
});

describe("the model a site's pictures are edited with (D349, D413)", () => {
  it("is the one chosen, else a gpt-image picture model at OpenAI, which edits too, else none", () => {
    expect(pictureEditModel("openai", "gpt-image-1.5", "my-edit-model")).toBe("my-edit-model");
    expect(pictureEditModel("openai", "gpt-image-1.5", null)).toBe("gpt-image-1.5");
    expect(pictureEditModel("openai_eu", "gpt-image-1", null)).toBe("gpt-image-1");
    expect(pictureEditModel("openai", "dall-e-3", null)).toBeNull();
    expect(pictureEditModel("custom", "gpt-image-1.5", null)).toBeNull();
    expect(pictureEditModel("openai", null, null)).toBeNull();
    expect(isGptImage(" GPT-Image-2 ")).toBe(true);
    expect(isGptImage("flux-pro")).toBe(false);
  });
});

describe("fallback text models (docs/100-day-challenge.md F1)", () => {
  const base = { provider: "gateway", baseUrl: "", apiKey: "", embeddingModel: "", textModel: "anthropic/claude-haiku-4.5", minSimilarity: "0.3", embeddingEuOnly: false, textEuOnly: true, zeroDataRetention: true, enabled: true };
  it("reads up to three, written provider/model, each once", () => {
    expect(aiProviderInput.parse({ ...base, fallbackModels: "anthropic/claude-sonnet-5, google/gemini-3.6-flash anthropic/claude-sonnet-5" }).fallbackModels).toEqual([
      "anthropic/claude-sonnet-5",
      "google/gemini-3.6-flash",
    ]);
    expect(aiProviderInput.parse({ ...base }).fallbackModels).toEqual([]);
    expect(aiProviderInput.safeParse({ ...base, fallbackModels: "a/b, c/d, e/f, g/h" }).success).toBe(false);
    expect(aiProviderInput.safeParse({ ...base, fallbackModels: "just-a-name" }).success).toBe(false);
  });
});


describe("Anthropic's Claude as a provider (D958)", () => {
  const claude = { ...valid, provider: "anthropic", apiKey: "sk-ant-secret", embeddingModel: "", textModel: "claude-haiku-5-5" };
  const problems = (input: Record<string, unknown>) => {
    const result = aiProviderInput.safeParse({ ...claude, ...input });
    return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
  };

  it("is offered with its own address and Claude's models to choose from, for text and for pictures it looks at", () => {
    const info = providerInfo("anthropic");
    expect(AI_PROVIDERS.map((p) => p.id)).toContain("anthropic");
    expect(apiBaseUrl("anthropic", null)).toBe("https://api.anthropic.com");
    expect(info.textModels).toEqual(expect.arrayContaining(["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"]));
    expect(info.visionModels.map((v) => v.model)).toContain("claude-opus-5-5");
    expect(info.embeddingModels).toEqual([]);
    expect(info.onlyText).toBe(true);
    expect(AI_PROVIDERS.filter((p) => p.onlyText).map((p) => p.id)).toEqual(["anthropic"]);
    expect(aiProviderInput.parse(claude)).toMatchObject({ provider: "anthropic", textModel: "claude-haiku-5-5", embeddingModel: null });
  });

  it("names no model Anthropic has not, and takes pictures and the live voice from another provider only", () => {
    expect(problems({ embeddingModel: "voyage-3" })).toEqual([expect.stringMatching(/^embeddingModel: Anthropic \(Claude\) has no search model/)]);
    expect(problems({ transcriptionModel: "whisper-1" })).toEqual([expect.stringMatching(/^transcriptionModel: /)]);
    expect(problems({ imageModel: "gpt-image-1.5" })).toEqual([expect.stringMatching(/^imageModel: Anthropic \(Claude\) has no picture model/)]);
    expect(problems({ liveModel: "gpt-live-1" })).toEqual([expect.stringMatching(/^liveModel: /)]);
    // From OpenAI, with its own key, pictures and the live voice go with Claude for text.
    expect(problems({ imageProvider: "openai", imageApiKey: "sk-openai", imageModel: "gpt-image-1.5" })).toEqual([]);
    expect(problems({ liveProvider: "openai", liveApiKey: "sk-openai", liveModel: "gpt-live-1" })).toEqual([]);
    // Claude is never where pictures or the live voice come from, whatever the provider above.
    expect(problems({ provider: "openai", imageProvider: "anthropic", imageApiKey: "sk-ant", imageModel: "claude-opus-5-5" })).toEqual([
      expect.stringMatching(/^imageProvider: Anthropic \(Claude\) makes no pictures/),
    ]);
    expect(problems({ provider: "openai", liveProvider: "anthropic", liveApiKey: "sk-ant", liveModel: "x" })).toEqual([
      expect.stringMatching(/^liveProvider: /),
    ]);
  });
});

describe("outOfCredits", () => {
  it("knows each provider's way of saying the account is empty", () => {
    expect(outOfCredits(402, "Payment required")).toBe(true);
    expect(outOfCredits(400, "Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.")).toBe(true);
    expect(outOfCredits(429, "You exceeded your current quota, please check your plan and billing details.")).toBe(true);
    expect(outOfCredits(429, '{"error":{"code":"insufficient_quota"}}')).toBe(true);
    expect(outOfCredits(403, "Insufficient funds: add credits to your AI Gateway balance.")).toBe(true);
    expect(outOfCredits(402, "This request's maximum cost exceeds your available credits.")).toBe(true);
    expect(outOfCredits(null, "quota_exceeded")).toBe(true);
  });

  it("leaves every other refusal to its own handling", () => {
    expect(outOfCredits(429, "Rate limit reached for requests per minute.")).toBe(false);
    expect(outOfCredits(401, "Invalid API key.")).toBe(false);
    expect(outOfCredits(400, "max_tokens is too large")).toBe(false);
    expect(outOfCredits(503, "Overloaded")).toBe(false);
    expect(outOfCredits(null, "No answer within 60 seconds.")).toBe(false);
  });
});
