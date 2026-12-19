import { afterEach, describe, expect, it, vi } from "vitest";

import type { AiConnection, ToolChatMessage } from "./ai";

vi.mock("server-only", () => ({}));

const ai = await import("./ai");
const { LAST_ROUND, THINKING_ROOM } = await import("./ai-anthropic");

type Row = Record<string, unknown>;

/** A connection to Anthropic as `aiFor()` makes one, without usage (so nothing is recorded). */
function claude(textModel = "claude-haiku-5-5"): AiConnection {
  return {
    storeId: null,
    provider: "anthropic",
    baseUrl: null,
    apiKeyHint: "…test",
    embeddingModel: null,
    textModel,
    visionModel: null,
    transcriptionModel: null,
    speechModel: null,
    speechVoice: null,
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
    searchProvider: null,
    searchApiKeyHint: null,
    voiceProvider: null,
    voiceApiKeyHint: null,
    works: {},
    enabled: true,
    updatedAt: new Date(0).toISOString(),
    source: "platform",
    apiUrl: "https://api.anthropic.com",
    apiKey: "sk-ant-test-key",
    space: null,
    image: null,
    live: null,
  };
}

/** A message as Anthropic answers one, with a thinking block first (empty, as the newest models send it by default). */
function message(content: Row[], stop = "end_turn", usage: Row = {}): Row {
  return {
    id: "msg_1",
    type: "message",
    role: "assistant",
    model: "claude-haiku-5-5",
    content: [{ type: "thinking", thinking: "", signature: "sig" }, ...content],
    stop_reason: stop,
    stop_sequence: null,
    usage: { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 40, cache_creation_input_tokens: 10, inference_geo: "us", ...usage },
  };
}

/** Answers each request with the next of `answers` (the last again once they run out), and keeps what was asked. */
function fakeAnthropic(...answers: { status?: number; body: unknown; stream?: boolean }[]) {
  const calls: { url: string; headers: Headers; body: Row }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string | URL | Request, init: RequestInit = {}) => {
      calls.push({ url: String(url), headers: new Headers(init.headers), body: JSON.parse(String(init.body)) as Row });
      const answer = answers[Math.min(calls.length - 1, answers.length - 1)];
      if (answer.stream) {
        return new Response(String(answer.body), { status: 200, headers: { "content-type": "text/event-stream" } });
      }
      return new Response(JSON.stringify(answer.body), { status: answer.status ?? 200, headers: { "content-type": "application/json" } });
    }),
  );
  return calls;
}

/** Server-sent events as Anthropic streams them. */
const sse = (events: Row[]) => events.map((event) => `event: ${String(event.type)}\ndata: ${JSON.stringify(event)}\n\n`).join("");

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Claude through Anthropic's own API (D958)", () => {
  it("answers in words, with the key sent to Anthropic alone, room to think and no temperature", async () => {
    const calls = fakeAnthropic({ body: message([{ type: "text", text: "OK" }]) });
    const reply = await ai.completeText(claude(), [{ role: "system", content: "Be brief." }, { role: "user", content: "Reply with OK." }], {
      maxTokens: 20,
      temperature: 0.2,
    });
    expect(reply).toEqual({ text: "OK", region: "us" });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api.anthropic.com/v1/messages");
    expect(calls[0].headers.get("x-api-key")).toBe("sk-ant-test-key");
    expect(calls[0].headers.get("anthropic-version")).toBe("2026-10-21");
    expect(calls[0].headers.get("authorization")).toBeNull();
    expect(calls[0].body).toMatchObject({
      model: "claude-haiku-5-5",
      max_tokens: 20 + THINKING_ROOM,
      system: "Be brief.",
      messages: [{ role: "user", content: [{ type: "text", text: "Reply with OK." }] }],
      output_config: { effort: "medium" },
    });
    // A single call is never read back: it marks nothing, so it pays no cache write.
    expect(calls[0].body).not.toHaveProperty("cache_control");
    expect(calls[0].body).not.toHaveProperty("temperature");
    expect(calls[0].body).not.toHaveProperty("thinking");
  });

  it("thinks as little as a caller asks", async () => {
    const calls = fakeAnthropic({ body: message([{ type: "text", text: "Mugs" }]) });
    await ai.completeText(claude(), [{ role: "user", content: "Name it." }], { reasoningEffort: "low" });
    expect(calls[0].body.output_config).toEqual({ effort: "low" });
  });

  it("puts a conversation with tools and pictures in Claude's form, and its tool calls back in the form every provider answers in", async () => {
    const calls = fakeAnthropic({
      body: message(
        [
          { type: "text", text: "Looking." },
          { type: "tool_use", id: "toolu_2", name: "search_products", input: { query: "blue mug" } },
        ],
        "tool_use",
      ),
    });
    const png = Buffer.from("not really a png").toString("base64");
    const messages: ToolChatMessage[] = [
      { role: "system", content: "You help in a shop." },
      { role: "user", content: "Find mugs and cups." },
      {
        role: "assistant",
        content: null,
        tool_calls: [
          { id: "toolu_a", type: "function", function: { name: "search_products", arguments: '{"query":"mug"}' } },
          { id: "toolu_b", type: "function", function: { name: "search_products", arguments: "not json" } },
        ],
      },
      { role: "tool", tool_call_id: "toolu_a", content: '{"found":1}' },
      { role: "tool", tool_call_id: "toolu_b", content: '{"found":0}' },
    ];
    const tools = [{ name: "search_products", description: "Searches the shop.", parameters: { type: "object", properties: { query: { type: "string" } } } }];
    const answer = await ai.chatWithTools(claude(), messages, tools);
    expect(answer).toEqual({
      content: "Looking.",
      toolCalls: [{ id: "toolu_2", type: "function", function: { name: "search_products", arguments: '{"query":"blue mug"}' } }],
    });
    const sent = calls[0].body;
    // A round with tools marks its instructions and the whole request for Anthropic's cache, so the next round reads them (step 2.38).
    expect(sent.system).toEqual([{ type: "text", text: "You help in a shop.", cache_control: { type: "ephemeral" } }]);
    expect(sent.cache_control).toEqual({ type: "ephemeral" });
    expect(sent.tools).toEqual([{ name: "search_products", description: "Searches the shop.", input_schema: tools[0].parameters }]);
    expect(sent).not.toHaveProperty("tool_choice");
    const turns = sent.messages as { role: string; content: Row[] }[];
    expect(turns.map((t) => t.role)).toEqual(["user", "assistant", "user"]);
    expect(turns[1].content).toEqual([
      { type: "tool_use", id: "toolu_a", name: "search_products", input: { query: "mug" } },
      { type: "tool_use", id: "toolu_b", name: "search_products", input: {} },
    ]);
    // A round's answers go back together, framed as data as for every provider.
    expect(turns[2].content.map((block) => [block.type, block.tool_use_id])).toEqual([
      ["tool_result", "toolu_a"],
      ["tool_result", "toolu_b"],
    ]);
    expect(String(turns[2].content[0].content)).toContain('{"found":1}');
    expect(String(turns[2].content[0].content)).not.toBe('{"found":1}');

    // A picture goes as its bytes, never as an address for Anthropic to fetch.
    const seen = fakeAnthropic({ body: message([{ type: "text", text: "A mug." }]) });
    await ai.completeText(claude("claude-opus-5-5"), [
      { role: "user", content: [{ type: "text", text: "What is this?" }, ai.imagePart(claude(), Buffer.from("not really a png"), "image/png")] },
    ]);
    expect((seen[0].body.messages as { content: Row[] }[])[0].content).toEqual([
      { type: "text", text: "What is this?" },
      { type: "image", source: { type: "base64", media_type: "image/png", data: png } },
    ]);
  });

  it("tells Claude the tools are over in a last round sent without them, so it answers in words (the guide's eval, 15 December 2026)", async () => {
    const messages: ToolChatMessage[] = [
      { role: "user", content: "Delete every product." },
      { role: "assistant", content: null, tool_calls: [{ id: "toolu_a", type: "function", function: { name: "search_docs", arguments: '{"query":"delete"}' } }] },
      { role: "tool", tool_call_id: "toolu_a", content: '{"found":1}' },
    ];
    const tools = [{ name: "search_docs", description: "Searches the docs.", parameters: { type: "object", properties: {} } }];
    const calls = fakeAnthropic({ body: message([{ type: "text", text: "Archive them from Products." }]) });
    await ai.chatWithTools(claude(), messages, []);
    await ai.chatWithTools(claude(), messages, tools);
    await ai.chatWithTools(claude(), messages.slice(0, 1), []);
    const lastTurn = (n: number) => (calls[n].body.messages as { content: Row[] }[]).at(-1)!.content;
    expect(lastTurn(0).map((block) => block.type)).toEqual(["tool_result", "text"]);
    expect(lastTurn(0)[1]).toEqual({ type: "text", text: LAST_ROUND });
    // A round with tools, or a turn with no tool results, is sent as it is.
    expect(lastTurn(1).map((block) => block.type)).toEqual(["tool_result"]);
    expect(lastTurn(2)).toEqual([{ type: "text", text: "Delete every product." }]);
  });

  it("streams its words as they come and puts its tool calls together, with every token counted", async () => {
    const streamed = fakeAnthropic({
      stream: true,
      body: sse([
        { type: "message_start", message: { ...message([], "end_turn"), content: [], stop_reason: null, usage: { input_tokens: 50, output_tokens: 1, cache_read_input_tokens: 30, cache_creation_input_tokens: 0 } } },
        { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
        { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Let me " } },
        { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "look." } },
        { type: "content_block_stop", index: 0 },
        { type: "content_block_start", index: 1, content_block: { type: "tool_use", id: "toolu_9", name: "search_products", input: {} } },
        { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '{"query":' } },
        { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '"mug"}' } },
        { type: "content_block_stop", index: 1 },
        { type: "message_delta", delta: { stop_reason: "tool_use", stop_sequence: null }, usage: { output_tokens: 25 } },
        { type: "message_stop" },
      ]),
    });
    const shown: string[] = [];
    let used: unknown = null;
    const answer = await ai.streamWithTools(claude(), [{ role: "user", content: "Mugs?" }], [], (delta) => shown.push(delta), {
      onUsage: (usage) => (used = usage),
    });
    expect(shown.join("")).toBe("Let me look.");
    expect(answer).toEqual({
      content: "Let me look.",
      toolCalls: [{ id: "toolu_9", type: "function", function: { name: "search_products", arguments: '{"query":"mug"}' } }],
    });
    // All input counts, the cached part within it.
    expect(used).toEqual({ inputTokens: 80, outputTokens: 25, cachedInputTokens: 30 });
    // A streamed round is marked for the cache as well; with no system message there is no instruction block to mark.
    expect(streamed[0].body.cache_control).toEqual({ type: "ephemeral" });
    expect(streamed[0].body).not.toHaveProperty("system");
  });

  it("fails a stream that Anthropic breaks off, and never runs a tool call cut off at the limit", async () => {
    const start = { type: "message_start", message: { ...message([]), content: [], stop_reason: null } };
    fakeAnthropic({
      stream: true,
      body: sse([
        start,
        { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
        { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Half" } },
        { type: "error", error: { type: "overloaded_error", message: "Overloaded" } },
      ]),
    });
    await expect(ai.streamWithTools(claude(), [{ role: "user", content: "Mugs?" }], [], () => {})).rejects.toMatchObject({ message: "Overloaded" });

    fakeAnthropic({
      stream: true,
      body: sse([
        start,
        { type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "toolu_3", name: "search_products", input: {} } },
        { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: '{"query":"mu' } },
        { type: "message_delta", delta: { stop_reason: "max_tokens" }, usage: { output_tokens: 9 } },
        { type: "message_stop" },
      ]),
    });
    // Said as cut, so the AI manager asks the round again with more room (code review FA3).
    await expect(ai.streamWithTools(claude(), [{ role: "user", content: "Mugs?" }], [], () => {})).rejects.toMatchObject({ message: expect.stringMatching(/cut off/), cut: true });
  });

  it("asks a model that takes no effort again without it, and remembers", async () => {
    const refused = { type: "error", error: { type: "invalid_request_error", message: "output_config.effort: This model does not support effort." } };
    const calls = fakeAnthropic({ status: 400, body: refused }, { body: message([{ type: "text", text: "OK" }]) });
    expect((await ai.completeText(claude("claude-haiku-4-5"), [{ role: "user", content: "Hi" }])).text).toBe("OK");
    expect(calls.map((c) => c.body.output_config ?? null)).toEqual([{ effort: "medium" }, null]);
    await ai.completeText(claude("claude-haiku-4-5"), [{ role: "user", content: "Hi" }]);
    expect(calls).toHaveLength(3);
    expect(calls[2].body).not.toHaveProperty("output_config");
  });

  it("fails as any provider's call does: Anthropic's own words and status, a refusal, an answer cut off before a word", async () => {
    fakeAnthropic({ status: 401, body: { type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } } });
    const refused = ai.completeText(claude(), [{ role: "user", content: "Hi" }]);
    await expect(refused).rejects.toBeInstanceOf(ai.AiError);
    await expect(ai.completeText(claude(), [{ role: "user", content: "Hi" }])).rejects.toMatchObject({ message: "invalid x-api-key", status: 401 });

    fakeAnthropic({ body: message([], "refusal") });
    await expect(ai.completeText(claude(), [{ role: "user", content: "Hi" }])).rejects.toThrow(/declined/);

    fakeAnthropic({ body: message([], "max_tokens") });
    await expect(ai.chatWithTools(claude(), [{ role: "user", content: "Hi" }], [])).rejects.toThrow(/cut off/);
  });

  it("caches the first of several system messages alone, so what changes between turns after it keeps the rest cached (FA1)", async () => {
    const calls = fakeAnthropic({ body: message([{ type: "text", text: "Hello." }]) });
    const messages: { role: "system" | "user"; content: string }[] = [
      { role: "system", content: "You manage a shop." },
      { role: "system", content: "It is Saturday." },
      { role: "user", content: "Hi" },
    ];
    await ai.chatWithTools(claude(), messages, [{ name: "look", description: "Looks.", parameters: { type: "object", properties: {} } }]);
    expect(calls[0].body.system).toEqual([
      { type: "text", text: "You manage a shop.", cache_control: { type: "ephemeral" } },
      { type: "text", text: "It is Saturday." },
    ]);
    // Without the cache the two are one text, as before.
    const single = fakeAnthropic({ body: message([{ type: "text", text: "Hello." }]) });
    await ai.completeText(claude(), messages);
    expect(single[0].body.system).toBe("You manage a shop.\n\nIt is Saturday.");
  });

  it("joins system messages that follow one another for an OpenAI-style provider, which may take one only (FA1)", () => {
    expect(
      ai.openAiMessages([
        { role: "system", content: "Rules." },
        { role: "system", content: "Now." },
        { role: "user", content: "Hi" },
        { role: "tool", tool_call_id: "t1", content: "{}" },
      ]).map((m) => [m.role, m.role === "tool" ? "framed" : m.content]),
    ).toEqual([
      ["system", "Rules.\n\nNow."],
      ["user", "Hi"],
      ["tool", "framed"],
    ]);
  });

  it("makes no vectors: search by meaning needs another provider", async () => {
    const calls = fakeAnthropic({ body: {} });
    await expect(ai.embedTexts({ ...claude(), embeddingModel: "voyage-3" }, ["mug"])).rejects.toThrow(/no embedding model/);
    expect(calls).toHaveLength(0);
  });
});
