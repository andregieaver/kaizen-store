import "server-only";

import { AiError, providerRefusal, type ChatMessage, type ContentPart, type ToolCall, type ToolChatMessage, type ToolDefinition } from "./ai";

/**
 * Claude through Anthropic's own Messages API (D958), for the `anthropic` provider. Every other provider speaks the OpenAI-compatible
 * API that `ai.ts` calls; Anthropic's own is called here, with fetch as `ai.ts` calls the others (no SDK: Anthropic's brings
 * OpenTelemetry, which Next.js then loads into every function), and the messages, tools and pictures `ai.ts` holds are put into its
 * form and its answer back into theirs, so a feature gets the same answer from every provider. `ai.ts` loads this file with import()
 * only for a call that goes to Anthropic.
 */

/** The version of the Messages API these requests are written for: it takes no temperature, and none is sent. */
const API_VERSION = "2026-10-21";

/** What `ai.ts` needs of a connection to call Claude. */
export type ClaudeConnection = { apiUrl: string; apiKey: string; textModel: string | null; source?: "store" | "platform" };

/** One answer of Claude's in `ai.ts`'s terms, with its tokens in the form `readTokens()` reads. */
export type ClaudeAnswer = {
  text: string;
  toolCalls: ToolCall[];
  usage: { input_tokens: number; output_tokens: number; cache_read_input_tokens: number };
  /** Where Anthropic ran it (`us`, `global`), as its answer says. */
  region: string | null;
  /** The text stopped at the output limit (code review FA3). */
  cut?: boolean;
};

/**
 * Claude counts its thinking in `max_tokens`, and its newest models always think (Claude Opus 5.5 cannot be told not to): the limit a
 * caller gives is for the answer, and this is room for the thinking before it, so a short limit is not spent before a word is written.
 * Only the tokens used are billed; the round's time limit still holds.
 */
export const THINKING_ROOM = 8_000;

/** How hard Claude thinks: what the caller asks, else medium, enough for a round of tools and quicker than some models' own high. */
export type ClaudeEffort = "low" | "medium";

/**
 * Cached input (bloat review step 2.38): a round with tools marks its instructions (with the tools before them) and, through the
 * request's own mark, everything sent so far, so the next round of the turn, and the next turn within five minutes, reads them from
 * Anthropic's cache at a tenth of the price or less and starts sooner. Writing costs a quarter more once, so a single call (`complete()`)
 * marks nothing: it would pay that and never read it back. A prefix below the model's minimum is simply not cached.
 */
const CACHED = { type: "ephemeral" } as const;

/** Models that refused an effort (Claude Haiku 4.5 and older take none), so later calls leave it out (per server instance). */
const noEffort = new Set<string>();

/** A block of a message as the Messages API takes it. */
type Block =
  | { type: "text"; text: string }
  | { type: "image"; source: { type: "base64"; media_type: string; data: string } | { type: "url"; url: string } }
  | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> }
  | { type: "tool_result"; tool_use_id: string; content: string };

/** A turn of a conversation as the Messages API takes it. */
type Turn = { role: "user" | "assistant"; content: Block[] };

/** The tokens of an answer as Anthropic counts them. */
type Usage = {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  inference_geo?: string | null;
};

/** Claude's answer as the Messages API gives it, with only what is read here (thinking blocks are passed over). */
export type ClaudeMessage = {
  content: ({ type: "text"; text: string } | { type: "tool_use"; id: string; name: string; input: unknown } | { type: string })[];
  stop_reason: string | null;
  usage: Usage;
};

/** The words of a message's parts (pictures left out). */
const wordsOf = (content: string | ContentPart[]): string =>
  typeof content === "string" ? content : content.map((part) => (part.type === "text" ? part.text : "")).join("");

/** A part of `ai.ts`'s as a block of Claude's: a picture's `data:` address becomes its bytes, so Anthropic never fetches anything of ours. */
function blockOf(part: ContentPart): Block | null {
  if (part.type === "text") return part.text.trim() ? { type: "text", text: part.text } : null;
  const url = typeof part.image_url === "string" ? part.image_url : part.image_url.url;
  const inline = /^data:(image\/[\w.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(url);
  if (!inline) return { type: "image", source: { type: "url", url } };
  return { type: "image", source: { type: "base64", media_type: inline[1], data: inline[2] } };
}

/** A tool call's arguments as the object Claude sent; `{}` where they are not one (a call never fails on them here). */
function inputOf(call: ToolCall): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(call.function.arguments || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/**
 * A conversation in Claude's form: the system messages as its system prompt, each tool's answer as a `tool_result` in a user turn (the
 * answers of one round in one turn), and turns of the same speaker joined. Thinking is never sent back: `ai.ts` keeps none, and a
 * history without it is one Claude takes from any model.
 */
export function toClaude(messages: (ChatMessage | ToolChatMessage)[]): { system: string | null; systemParts: string[]; messages: Turn[] } {
  const system: string[] = [];
  const turns: Turn[] = [];
  const add = (role: "user" | "assistant", blocks: Block[]) => {
    if (blocks.length === 0) return;
    const last = turns.at(-1);
    if (last?.role === role) last.content.push(...blocks);
    else turns.push({ role, content: blocks });
  };
  for (const message of messages) {
    if (message.role === "system") {
      const words = wordsOf(message.content);
      if (words.trim()) system.push(words);
    } else if (message.role === "tool") {
      add("user", [{ type: "tool_result", tool_use_id: message.tool_call_id, content: message.content }]);
    } else if (message.role === "assistant") {
      const words = message.content === null ? "" : wordsOf(message.content);
      const calls = "tool_calls" in message ? (message.tool_calls ?? []) : [];
      add("assistant", [
        ...(words.trim() ? [{ type: "text" as const, text: words }] : []),
        ...calls.map((call): Block => ({ type: "tool_use", id: call.id, name: call.function.name, input: inputOf(call) })),
      ]);
    } else {
      const parts: ContentPart[] = typeof message.content === "string" ? [{ type: "text", text: message.content }] : message.content;
      add("user", parts.map(blockOf).filter((block): block is Block => block !== null));
    }
  }
  // Claude's conversation starts with the person: an earlier answer kept first is put after a line saying so.
  if (turns[0]?.role === "assistant") turns.unshift({ role: "user", content: [{ type: "text", text: "(The conversation so far.)" }] });
  return { system: system.length > 0 ? system.join("\n\n") : null, systemParts: system, messages: turns };
}

/** What a round sent without tools after tool calls says, so Claude answers in words rather than with nothing. */
export const LAST_ROUND = "(No more tools in this turn: answer now, in words, with what the tools gave.)";

/**
 * Every agent's last round is sent without tools, so the model answers with what it has (the AI manager, the guide, the chat, the eval).
 * Claude, given its own tool calls and their results but no tools and no word, can end with an empty answer (the guide in the agents'
 * eval, 15 December 2026): a turn that ends with tool results is told the tools are over.
 */
export function closeToolRounds(turns: Turn[]): void {
  const last = turns.at(-1);
  if (last?.role === "user" && last.content.some((block) => block.type === "tool_result")) last.content.push({ type: "text", text: LAST_ROUND });
}

/** Claude's answer in `ai.ts`'s terms; a refusal, or an answer cut off before it ends, is an `AiError` as any failed call. */
export function fromClaude(message: ClaudeMessage): ClaudeAnswer {
  let text = "";
  const toolCalls: ToolCall[] = [];
  for (const block of message.content) {
    if (block.type === "text" && "text" in block) text += block.text;
    else if (block.type === "tool_use" && "input" in block) {
      toolCalls.push({ id: block.id, type: "function", function: { name: block.name, arguments: JSON.stringify(block.input ?? {}) } });
    }
  }
  if (message.stop_reason === "refusal") throw new AiError("Claude declined to answer this.");
  // A tool call cut off at the limit carries half its arguments: never run.
  const cut = message.stop_reason === "max_tokens";
  if (cut && toolCalls.length > 0) throw new AiError("The answer was cut off at its length limit.", null, true);
  if (!text.trim() && toolCalls.length === 0) {
    throw cut ? new AiError("The answer was cut off at its length limit.", null, true) : new AiError("The provider's answer held no text.");
  }
  const used = message.usage;
  const cached = used.cache_read_input_tokens ?? 0;
  return {
    text,
    toolCalls,
    // Anthropic counts cached and newly cached input apart from the rest; usage counts all input, the cached part within it (as OpenAI's).
    usage: { input_tokens: used.input_tokens + cached + (used.cache_creation_input_tokens ?? 0), output_tokens: used.output_tokens, cache_read_input_tokens: cached },
    region: used.inference_geo ?? null,
    ...(cut && { cut: true }),
  };
}

type Row = Record<string, unknown>;

/** Anthropic's words for a failed request (`{ type: "error", error: { message } }`), else the start of what it sent. */
function errorWords(text: string): string {
  try {
    const error = (JSON.parse(text) as Row).error as Row | string | undefined;
    if (typeof error === "string") return error;
    if (typeof error?.message === "string") return error.message;
  } catch {
    // Not JSON: the start of the text, or the status, says enough.
  }
  return text.slice(0, 200);
}

/** A usage figure, where Anthropic sent a number. */
const count = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined);

/**
 * A streamed answer read to its end, its words handed to `onText` as they come: the message Anthropic starts with, each block as its
 * deltas build it, and the stop reason and final counts its `message_delta` carries. An `error` event in the stream fails the call.
 */
async function readStream(body: NonNullable<Response["body"]>, onText: (delta: string) => void): Promise<ClaudeMessage> {
  const message: ClaudeMessage = { content: [], stop_reason: null, usage: { input_tokens: 0, output_tokens: 0 } };
  const blocks = new Map<number, { type: string; text: string; id: string; name: string; json: string }>();
  const usage = message.usage as Record<string, unknown>;
  const addUsage = (counts: unknown) => {
    if (!counts || typeof counts !== "object") return;
    for (const [key, value] of Object.entries(counts as Row)) {
      if (count(value) !== undefined || (key === "inference_geo" && typeof value === "string")) usage[key] = value;
    }
  };
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const data = line.startsWith("data:") ? line.slice(5).trim() : "";
      if (!data) continue;
      let event: Row;
      try {
        event = JSON.parse(data) as Row;
      } catch {
        continue;
      }
      const index = Number(event.index ?? 0);
      if (event.type === "message_start") addUsage((event.message as Row | undefined)?.usage);
      else if (event.type === "content_block_start") {
        const start = (event.content_block ?? {}) as Row;
        blocks.set(index, { type: String(start.type), text: "", id: String(start.id ?? ""), name: String(start.name ?? ""), json: "" });
      } else if (event.type === "content_block_delta") {
        const block = blocks.get(index);
        const delta = (event.delta ?? {}) as Row;
        if (!block) continue;
        if (delta.type === "text_delta" && typeof delta.text === "string" && delta.text) {
          block.text += delta.text;
          onText(delta.text);
        } else if (delta.type === "input_json_delta" && typeof delta.partial_json === "string") block.json += delta.partial_json;
      } else if (event.type === "message_delta") {
        const stop = (event.delta as Row | undefined)?.stop_reason;
        if (typeof stop === "string") message.stop_reason = stop;
        addUsage(event.usage);
      } else if (event.type === "error") throw new AiError(errorWords(data) || "The provider stopped answering.");
    }
  }
  for (const [, block] of [...blocks.entries()].sort(([a], [b]) => a - b)) {
    if (block.type === "text") message.content.push({ type: "text", text: block.text });
    else if (block.type === "tool_use") {
      let input: unknown = {};
      try {
        input = block.json.trim() ? JSON.parse(block.json) : {};
      } catch {
        // A whole stream always closes a tool's arguments: these were cut off.
        if (message.stop_reason !== "max_tokens") throw new AiError("A tool call in Claude's answer came back unreadable.");
      }
      message.content.push({ type: "tool_use", id: block.id, name: block.name, input });
    }
  }
  return message;
}

/**
 * One answer from Claude: its text, or the tools it asks for. With `onText` the answer is streamed and its words handed over as they
 * come (D94); the answer is the same either way.
 */
export async function askClaude(
  connection: ClaudeConnection,
  messages: (ChatMessage | ToolChatMessage)[],
  tools: ToolDefinition[],
  options: {
    maxTokens: number;
    timeoutMs: number;
    effort?: ClaudeEffort;
    signal?: AbortSignal;
    onText?: (delta: string) => void;
    /** The call is one round of several over the same instructions and tools (a conversation with tools): see `CACHED`. */
    cache?: boolean;
  },
): Promise<ClaudeAnswer> {
  const model = connection.textModel;
  if (!model) throw new AiError("No text model is set.");
  const { system, systemParts, messages: turns } = toClaude(messages);
  if (tools.length === 0) closeToolRounds(turns);
  const params = {
    model,
    max_tokens: options.maxTokens + THINKING_ROOM,
    messages: turns,
    // Cached, each system message is its own block and the first carries the mark: a caller that puts what changes between turns (the
    // time, the page, memories) in a later system message keeps the tools and the unchanging instructions cached across turns (FA1).
    ...(system && {
      system: options.cache ? systemParts.map((text, i) => ({ type: "text", text, ...(i === 0 && { cache_control: CACHED }) })) : system,
    }),
    ...(options.cache && { cache_control: CACHED }),
    ...(tools.length > 0 && { tools: tools.map((tool) => ({ name: tool.name, description: tool.description, input_schema: tool.parameters })) }),
    ...(options.onText && { stream: true }),
  };
  const seconds = Math.round(options.timeoutMs / 1000);
  const timeout = AbortSignal.timeout(options.timeoutMs);
  const signal = options.signal ? AbortSignal.any([timeout, options.signal]) : timeout;
  // One try, as every provider gets (`post()` in ai.ts): a round has its own time and a turn its own ceiling.
  const ask = async (effort: ClaudeEffort | null): Promise<ClaudeMessage> => {
    let response: Response;
    try {
      response = await fetch(`${connection.apiUrl}/v1/messages`, {
        method: "POST",
        // Only the key given is sent, and only to the address set for the provider.
        headers: { "x-api-key": connection.apiKey, "anthropic-version": API_VERSION, "content-type": "application/json" },
        body: JSON.stringify(effort ? { ...params, output_config: { effort } } : params),
        // A provider's address is set by an admin: never follow it elsewhere.
        redirect: "error",
        signal,
        cache: "no-store",
      });
    } catch (error) {
      if (options.signal?.aborted) throw error;
      throw new AiError(timeout.aborted ? `No answer within ${seconds} seconds.` : "The provider could not be reached.");
    }
    if (!response.ok || !response.body) {
      const text = await response.text().catch(() => "");
      throw providerRefusal("anthropic", errorWords(text) || `The provider answered ${response.status}.`, response.status, connection.source);
    }
    if (!options.onText) return (await response.json()) as ClaudeMessage;
    try {
      return await readStream(response.body, options.onText);
    } catch (error) {
      // Cut while streaming: by the round's time it is the provider's slowness, said as such; a Stop is thrown on as it was.
      if (error instanceof AiError || options.signal?.aborted) throw error;
      throw new AiError(timeout.aborted ? `No answer within ${seconds} seconds.` : "The provider stopped answering.");
    }
  };
  const effort = noEffort.has(model) ? null : (options.effort ?? "medium");
  try {
    return fromClaude(await ask(effort));
  } catch (error) {
    // A model that takes no effort says so in a 400 before any word: asked again without it, and remembered.
    if (!effort || !(error instanceof AiError) || error.status !== 400 || !/effort/i.test(error.message)) throw error;
    noEffort.add(model);
    return fromClaude(await ask(null));
  }
}
