import "server-only";

import Anthropic from "@anthropic-ai/sdk";

import { AiError, type ChatMessage, type ContentPart, type ToolCall, type ToolChatMessage, type ToolDefinition } from "./ai";

/**
 * Claude through Anthropic's own Messages API (D958), for the `anthropic` provider. Every other provider speaks the OpenAI-compatible
 * API that `ai.ts` calls; Anthropic is called with its own SDK, and the messages, tools and pictures `ai.ts` holds are put into its form
 * here and its answer back into theirs, so a feature gets the same answer from every provider. `ai.ts` loads this file with import()
 * only for a call that goes to Anthropic, so no route loads the SDK until one does.
 */

/** What `ai.ts` needs of a connection to call Claude. */
export type ClaudeConnection = { apiUrl: string; apiKey: string; textModel: string | null };

/** One answer of Claude's in `ai.ts`'s terms, with its tokens in the form `readTokens()` reads. */
export type ClaudeAnswer = {
  text: string;
  toolCalls: ToolCall[];
  usage: { input_tokens: number; output_tokens: number; cache_read_input_tokens: number };
  /** Where Anthropic ran it (`us`, `global`), as its answer says. */
  region: string | null;
};

/**
 * Claude counts its thinking in `max_tokens`, and its newest models always think (Claude Opus 5.5 cannot be told not to): the limit a
 * caller gives is for the answer, and this is room for the thinking before it, so a short limit is not spent before a word is written.
 * Only the tokens used are billed; the round's time limit still holds.
 */
export const THINKING_ROOM = 8_000;

/** How hard Claude thinks: what the caller asks, else medium, enough for a round of tools and quicker than some models' own high. */
export type ClaudeEffort = "low" | "medium";

/** Models that refused an effort (Claude Haiku 4.5 and older take none), so later calls leave it out (per server instance). */
const noEffort = new Set<string>();

type Block = Anthropic.ContentBlockParam;

/** The words of a message's parts (pictures left out). */
const wordsOf = (content: string | ContentPart[]): string =>
  typeof content === "string" ? content : content.map((part) => (part.type === "text" ? part.text : "")).join("");

/** A part of `ai.ts`'s as a block of Claude's: a picture's `data:` address becomes its bytes, so Anthropic never fetches anything of ours. */
function blockOf(part: ContentPart): Block | null {
  if (part.type === "text") return part.text.trim() ? { type: "text", text: part.text } : null;
  const url = typeof part.image_url === "string" ? part.image_url : part.image_url.url;
  const inline = /^data:(image\/[\w.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(url);
  if (!inline) return { type: "image", source: { type: "url", url } };
  return { type: "image", source: { type: "base64", media_type: inline[1] as Anthropic.Base64ImageSource["media_type"], data: inline[2] } };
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
export function toClaude(messages: (ChatMessage | ToolChatMessage)[]): { system: string | null; messages: Anthropic.MessageParam[] } {
  const system: string[] = [];
  const turns: { role: "user" | "assistant"; content: Block[] }[] = [];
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
  return { system: system.length > 0 ? system.join("\n\n") : null, messages: turns };
}

/** Claude's answer in `ai.ts`'s terms; a refusal, or an answer cut off before a word or a tool, is an `AiError` as any failed call. */
export function fromClaude(message: Anthropic.Message): ClaudeAnswer {
  let text = "";
  const toolCalls: ToolCall[] = [];
  for (const block of message.content) {
    if (block.type === "text") text += block.text;
    else if (block.type === "tool_use") {
      toolCalls.push({ id: block.id, type: "function", function: { name: block.name, arguments: JSON.stringify(block.input ?? {}) } });
    }
  }
  if (message.stop_reason === "refusal") throw new AiError("Claude declined to answer this.");
  if (!text.trim() && toolCalls.length === 0) {
    throw new AiError(message.stop_reason === "max_tokens" ? "The answer was cut off at its length limit." : "The provider's answer held no text.");
  }
  const used = message.usage;
  const cached = used.cache_read_input_tokens ?? 0;
  return {
    text,
    toolCalls,
    // Anthropic counts cached and newly cached input apart from the rest; usage counts all input, the cached part within it (as OpenAI's).
    usage: { input_tokens: used.input_tokens + cached + (used.cache_creation_input_tokens ?? 0), output_tokens: used.output_tokens, cache_read_input_tokens: cached },
    region: used.inference_geo ?? null,
  };
}

/** A failure of the SDK's as `ai.ts` says one; a Stop of the caller's is thrown on as it was. */
function failure(error: unknown, timedOut: boolean, seconds: number, stopped: boolean): unknown {
  if (stopped || error instanceof AiError) return error;
  if (timedOut || error instanceof Anthropic.APIConnectionTimeoutError) return new AiError(`No answer within ${seconds} seconds.`);
  if (error instanceof Anthropic.APIConnectionError) return new AiError("The provider could not be reached.");
  if (error instanceof Anthropic.APIError) {
    return new AiError(error.apiMessage || `The provider answered ${error.status ?? "nothing"}.`, typeof error.status === "number" ? error.status : null);
  }
  return error;
}

/**
 * One answer from Claude: its text, or the tools it asks for. With `onText` the answer is streamed and its words handed over as they
 * come (D94); the answer is the same either way.
 */
export async function askClaude(
  connection: ClaudeConnection,
  messages: (ChatMessage | ToolChatMessage)[],
  tools: ToolDefinition[],
  options: { maxTokens: number; timeoutMs: number; effort?: ClaudeEffort; signal?: AbortSignal; onText?: (delta: string) => void },
): Promise<ClaudeAnswer> {
  const model = connection.textModel;
  if (!model) throw new AiError("No text model is set.");
  const client = new Anthropic({
    apiKey: connection.apiKey,
    // Only the key given: a token or profile in the server's environment is never sent instead.
    authToken: null,
    baseURL: connection.apiUrl,
    timeout: options.timeoutMs,
    // One try, as every provider gets (`post()` in ai.ts): a round has its own time and a turn its own ceiling.
    maxRetries: 0,
    fetchOptions: { redirect: "error", cache: "no-store" },
  });
  const { system, messages: turns } = toClaude(messages);
  const params: Anthropic.MessageCreateParamsNonStreaming = {
    model,
    max_tokens: options.maxTokens + THINKING_ROOM,
    messages: turns,
    ...(system && { system }),
    ...(tools.length > 0 && {
      tools: tools.map((tool) => ({ name: tool.name, description: tool.description, input_schema: tool.parameters as Anthropic.Tool.InputSchema })),
    }),
  };
  const timeout = AbortSignal.timeout(options.timeoutMs);
  const signal = options.signal ? AbortSignal.any([timeout, options.signal]) : timeout;
  const ask = async (effort: ClaudeEffort | null): Promise<Anthropic.Message> => {
    const body = effort ? { ...params, output_config: { effort } } : params;
    if (!options.onText) return client.messages.create(body, { signal });
    const stream = client.messages.stream(body, { signal });
    const onText = options.onText;
    stream.on("text", (delta) => onText(delta));
    return stream.finalMessage();
  };
  const effort = noEffort.has(model) ? null : (options.effort ?? "medium");
  try {
    try {
      return fromClaude(await ask(effort));
    } catch (error) {
      // A model that takes no effort says so in a 400 before any word: asked again without it, and remembered.
      if (!effort || !(error instanceof Anthropic.BadRequestError) || !/effort/i.test(error.apiMessage ?? "")) throw error;
      noEffort.add(model);
      return fromClaude(await ask(null));
    }
  } catch (error) {
    throw failure(error, timeout.aborted, Math.round(options.timeoutMs / 1000), Boolean(options.signal?.aborted));
  }
}
