import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { AiProviderForm, type AiFormSettings } from "./ai-provider-form";

vi.mock("server-only", () => ({}));

const action = async () => ({ status: "idle" as const, messages: [] });
const render = (settings: AiFormSettings | null, checkVision?: () => Promise<never>) =>
  renderToString(createElement(AiProviderForm, { action, settings, ...(checkVision ? { checkVision } : {}) }));

const saved = (patch: Partial<AiFormSettings> = {}): AiFormSettings => ({
  provider: "gateway",
  baseUrl: null,
  apiKeyHint: "…1111",
  embeddingModel: null,
  textModel: "anthropic/claude-haiku-4.5",
  visionModel: null,
  transcriptionModel: null,
  speechModel: null,
  speechVoice: null,
  imageModel: null,
  imageProvider: null,
  imageBaseUrl: null,
  imageApiKeyHint: null,
  imageQuality: null,
  liveModel: null,
  liveVoice: null,
  liveProvider: null,
  liveBaseUrl: null,
  liveApiKeyHint: null,
  minSimilarity: 0.3,
  embeddingEuOnly: false,
  textEuOnly: false,
  zeroDataRetention: false,
  enabled: true,
  ...patch,
});

describe("the model that sees pictures, in the AI settings form (D163)", () => {
  it("is its own field, named for what it does, reachable by #vision", () => {
    const html = render(saved());
    expect(html).toMatch(/id="vision"/);
    expect(html).toContain("Model that sees pictures");
    expect(html).toContain('name="visionModel"');
    expect(html).toContain("copying another site&#x27;s page");
  });

  it("offers the provider's models that see pictures, each with what it is good for, as one press each", () => {
    const html = render(saved());
    expect(html).toContain("anthropic/claude-sonnet-5");
    expect(html).toContain("Most careful, for copying pages");
    expect(html).toContain("google/gemini-2.5-flash");
    expect(html).toMatch(/aria-pressed="false"/);
  });

  it("shows the saved vision model as chosen", () => {
    const html = render(saved({ visionModel: "anthropic/claude-sonnet-5" }));
    expect(html).toContain('value="anthropic/claude-sonnet-5"');
    expect(html).toMatch(/aria-pressed="true"/);
  });

  it("has the check only when a check is given, and says what it does and costs", () => {
    expect(render(saved())).not.toContain("Check that it sees pictures");
    const html = render(saved(), async () => ({}) as never);
    expect(html).toContain("Check that it sees pictures");
    expect(html).toContain("what colours are in it");
    expect(html).toContain("costs almost nothing");
  });

  it("has no suggestions for a provider of your own, but still the field", () => {
    const html = render(saved({ provider: "custom", baseUrl: "https://api.example.com/v1", textModel: "m" }));
    expect(html).toContain('name="visionModel"');
    expect(html).not.toContain("Models that usually see pictures");
  });
});

describe("each kind of work from its own provider, in the AI settings form (D959)", () => {
  it("offers Claude's owner one press to take search and the voice from OpenAI, and folds the types of work away", () => {
    const html = render(saved({ provider: "anthropic", textModel: "claude-haiku-5-5" }));
    expect(html).toContain("Take search and voice from OpenAI");
    expect(html).toContain('name="searchProvider"');
    expect(html).toContain('name="voiceProvider"');
    // Claude is never offered for search or the voice, but is for a type of text work.
    const options = (name: string) => new RegExp(`<select[^>]*name="${name}"[^>]*>([^]*?)</select>`).exec(html)?.[1] ?? "";
    expect(options("searchProvider")).toContain('value="openai"');
    expect(options("searchProvider")).not.toContain('value="anthropic"');
    expect(options("voiceProvider")).not.toContain('value="anthropic"');
    expect(options("conversationProvider")).toContain('value="anthropic"');
    expect(html).toMatch(/<details[^>]*>\s*<summary[^>]*>Text by type of work/);
    expect(html).not.toMatch(/<details[^>]*open[^>]*>\s*<summary[^>]*>Text by type of work/);
  });

  it("shows a part's own saved key, and says where a part shares one instead of asking again", () => {
    const html = render(
      saved({
        provider: "anthropic",
        textModel: "claude-haiku-5-5",
        searchProvider: "openai",
        searchApiKeyHint: "…ai-1",
        embeddingModel: "text-embedding-3-small",
        imageProvider: "openai",
        imageModel: "gpt-image-1",
        works: { conversation: { provider: "anthropic", model: "claude-sonnet-5-5", apiKeyHint: null } },
      }),
    );
    expect(html).not.toContain("Take search and voice from OpenAI");
    // Search keeps its own; pictures from OpenAI use it; conversations from Claude use the main key.
    expect(html).toContain("Leave empty to keep the saved key (…ai-1)");
    expect(html).toContain("Uses your saved OpenAI key (…ai-1).");
    expect(html).toContain("Uses the key above.");
    expect(html).toMatch(/<details[^>]*open[^>]*>\s*<summary[^>]*>Text by type of work/);
    expect(html).toContain('value="claude-sonnet-5-5"');
  });
});
