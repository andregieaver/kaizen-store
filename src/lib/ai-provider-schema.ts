import { z } from "zod";

import { AI_PROVIDER_IDS, AI_WORKS, IMAGE_QUALITIES, type AiWork, type ImageQuality, checkBaseUrl, providerInfo } from "./ai-provider";

/**
 * The schemas of ai-provider.ts (bloat review step 2.46), apart from its constants and helpers, so a screen that only reads a constant
 * or a helper loads no zod. Import this file only where a schema runs; ai-provider.ts imports it as a type alone.
 */

const modelName = z
  .string()
  .trim()
  .max(200, "A model name is at most 200 characters.")
  .regex(/^[\w.:/@+-]*$/, "A model name has only letters, digits and . : / @ + - _.")
  .transform((value) => value || null);

/** A key as pasted: empty keeps the one saved, or takes one shared (`keySources()`). */
const apiKey = z.string().trim().max(500, "That key is too long.").default("");

/** Where a part comes from (D959): empty is the main provider. */
const routeProvider = (what: string) =>
  z
    .string()
    .default("")
    .pipe(z.union([z.literal("").transform(() => null), z.enum(AI_PROVIDER_IDS, { error: `Choose where ${what} comes from.` })]));

/** The words for each type of text work in a problem. */
const WORK_WORDS: Record<AiWork, string> = { conversation: "conversations", background: "background work", quick: "quick reads" };

/** What the settings form sends; the key may be left empty to keep the one saved. */
export const aiProviderInput = z
  .object({
    provider: z.enum(AI_PROVIDER_IDS, { error: "Choose a provider." }),
    baseUrl: z.string().trim().max(300).default(""),
    apiKey: z.string().trim().max(500, "That key is too long.").default(""),
    embeddingModel: modelName,
    textModel: modelName,
    // The model that looks at pictures (D163): optional; empty uses the text model.
    visionModel: z.string().default("").pipe(modelName),
    // The voice (D81) is optional: forms and callers without it keep voice off.
    transcriptionModel: z.string().default("").pipe(modelName),
    speechModel: z.string().default("").pipe(modelName),
    speechVoice: z
      .string()
      .default("")
      .pipe(
        z
          .string()
          .trim()
          .max(100, "A voice's name is at most 100 characters.")
          .regex(/^[\w.:/@+-]*$/, "A voice's name has only letters, digits and . : / @ + - _.")
          .transform((value) => value || null),
      ),
    // Pictures (D92): optional, like the voice; another provider needs its own key.
    imageModel: z.string().default("").pipe(modelName),
    imageProvider: z
      .string()
      .default("")
      .pipe(z.union([z.literal("").transform(() => null), z.enum(AI_PROVIDER_IDS, { error: "Choose where pictures come from." })])),
    imageBaseUrl: z.string().trim().max(300).default(""),
    imageApiKey: z.string().trim().max(500, "That key is too long.").default(""),
    imageQuality: z
      .string()
      .default("")
      .pipe(
        z.union([
          z.literal("").transform(() => null),
          z.enum(Object.keys(IMAGE_QUALITIES) as [ImageQuality, ...ImageQuality[]], { error: "Choose a picture quality." }),
        ]),
      ),
    // Editing pictures (D349): a model at the picture provider, optional.
    imageEditModel: z.string().default("").pipe(modelName),
    // Live voice (D105): optional, like pictures; another provider needs its own key.
    liveModel: z.string().default("").pipe(modelName),
    liveVoice: z
      .string()
      .default("")
      .pipe(
        z
          .string()
          .trim()
          .max(100, "A voice's name is at most 100 characters.")
          .regex(/^[\w.:/@+-]*$/, "A voice's name has only letters, digits and . : / @ + - _.")
          .transform((value) => value || null),
      ),
    liveProvider: z
      .string()
      .default("")
      .pipe(z.union([z.literal("").transform(() => null), z.enum(AI_PROVIDER_IDS, { error: "Choose where the live voice comes from." })])),
    liveBaseUrl: z.string().trim().max(300).default(""),
    liveApiKey: z.string().trim().max(500, "That key is too long.").default(""),
    // Search by meaning, the voice and each type of text work from a provider of their own (D959): empty is the main provider. Their
    // models stay where they were (the search model, the voice models); each type of text work names its own, empty using the text model.
    searchProvider: routeProvider("search by meaning"),
    searchApiKey: apiKey,
    voiceProvider: routeProvider("the voice"),
    voiceApiKey: apiKey,
    conversationProvider: routeProvider("conversations"),
    conversationModel: z.string().default("").pipe(modelName),
    conversationApiKey: apiKey,
    backgroundProvider: routeProvider("background work"),
    backgroundModel: z.string().default("").pipe(modelName),
    backgroundApiKey: apiKey,
    quickProvider: routeProvider("quick reads"),
    quickModel: z.string().default("").pipe(modelName),
    quickApiKey: apiKey,
    minSimilarity: z.coerce
      .number({ error: "The similarity is a number from 0 to 1." })
      .min(0, "The similarity is a number from 0 to 1.")
      .max(1, "The similarity is a number from 0 to 1."),
    embeddingEuOnly: z.boolean(),
    textEuOnly: z.boolean(),
    zeroDataRetention: z.boolean(),
    fallbackModels: z
      .string()
      .default("")
      .transform((text) => [...new Set(text.split(/[\s,]+/).map((m) => m.trim()).filter(Boolean))])
      .pipe(
        z
          .array(z.string().max(100).regex(/^[\w.-]+\/[\w.:-]+$/, "A fallback model is written provider/model, such as anthropic/claude-sonnet-5."))
          .max(3, "Name at most three fallback models."),
      ),
    enabled: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (value.provider === "custom") {
      const checked = checkBaseUrl(value.baseUrl);
      if (!checked.ok) ctx.addIssue({ code: "custom", message: checked.problem, path: ["baseUrl"] });
    }
    if (value.imageProvider === "custom") {
      const checked = checkBaseUrl(value.imageBaseUrl);
      if (!checked.ok) ctx.addIssue({ code: "custom", message: `Pictures: ${checked.problem}`, path: ["imageBaseUrl"] });
    }
    // Claude makes neither pictures nor a live voice (`onlyText`): those come from another provider, or from none.
    if (value.imageProvider && providerInfo(value.imageProvider).onlyText) {
      ctx.addIssue({ code: "custom", message: `${providerInfo(value.imageProvider).name} makes no pictures: choose another provider for them.`, path: ["imageProvider"] });
    }
    if (value.liveProvider && providerInfo(value.liveProvider).onlyText) {
      ctx.addIssue({ code: "custom", message: `${providerInfo(value.liveProvider).name} has no live voice: choose another provider for it.`, path: ["liveProvider"] });
    }
    if (value.imageProvider && !value.imageModel) {
      ctx.addIssue({ code: "custom", message: "Name the picture model to use with the other provider.", path: ["imageModel"] });
    }
    if (value.liveProvider === "custom") {
      const checked = checkBaseUrl(value.liveBaseUrl);
      if (!checked.ok) ctx.addIssue({ code: "custom", message: `Live voice: ${checked.problem}`, path: ["liveBaseUrl"] });
    }
    if (value.liveProvider && !value.liveModel) {
      ctx.addIssue({ code: "custom", message: "Name the live voice model to use with the other provider.", path: ["liveModel"] });
    }
    // Search and the voice from another provider (D959): one that offers them, reached by its own address (an API of your own is the
    // main provider), with the models to use there.
    for (const [path, provider, what] of [
      ["searchProvider", value.searchProvider, "search model"],
      ["voiceProvider", value.voiceProvider, "voice"],
    ] as const) {
      if (provider === "custom") ctx.addIssue({ code: "custom", message: "An API of your own is reached as the main provider: choose it above.", path: [path] });
      else if (provider && providerInfo(provider).onlyText) {
        ctx.addIssue({ code: "custom", message: `${providerInfo(provider).name} has no ${what}: choose another provider for it.`, path: [path] });
      }
    }
    if (value.searchProvider && !value.embeddingModel) {
      ctx.addIssue({ code: "custom", message: `Name the search model to use with ${providerInfo(value.searchProvider).name}.`, path: ["embeddingModel"] });
    }
    if (value.voiceProvider && !value.transcriptionModel && !value.speechModel) {
      ctx.addIssue({ code: "custom", message: `Name the voice models to use with ${providerInfo(value.voiceProvider).name}.`, path: ["transcriptionModel"] });
    }
    // Each type of text work (D959): a provider of its own needs a model of its own.
    for (const work of AI_WORKS) {
      const provider = value[`${work}Provider`];
      if (provider === "custom") {
        ctx.addIssue({ code: "custom", message: "An API of your own is reached as the main provider: choose it above.", path: [`${work}Provider`] });
      } else if (provider && !value[`${work}Model`]) {
        ctx.addIssue({ code: "custom", message: `Name the model for ${WORK_WORDS[work]} from ${providerInfo(provider).name}.`, path: [`${work}Model`] });
      }
    }
    if (providerInfo(value.provider).onlyText) {
      // Claude writes and looks at pictures (D958); Anthropic offers nothing else the form names, so those come from another provider or none.
      const elsewhere: [path: string, model: string | null, what: string][] = [
        ...(value.searchProvider ? [] : [["embeddingModel", value.embeddingModel, "search model"] as [string, string | null, string]]),
        ...(value.voiceProvider
          ? []
          : [["transcriptionModel", value.transcriptionModel, "speech to text"] as [string, string | null, string], ["speechModel", value.speechModel, "text to speech"] as [string, string | null, string]]),
        ...(value.imageProvider ? [] : [["imageModel", value.imageModel, "picture model"] as [string, string | null, string]]),
        ...(value.liveProvider ? [] : [["liveModel", value.liveModel, "live voice"] as [string, string | null, string]]),
      ];
      for (const [path, model, what] of elsewhere) {
        if (model) ctx.addIssue({ code: "custom", message: `${providerInfo(value.provider).name} has no ${what}: leave ${model} out, or take it from another provider.`, path: [path] });
      }
    }
    if (!value.embeddingModel && !value.textModel) {
      ctx.addIssue({ code: "custom", message: "Name at least one model.", path: ["embeddingModel"] });
    }
  });

/** A part's provider, key and model as `commerce.ai_providers.routes` keeps them (D959): the key encrypted, null where the main key is used. */
export const storedRoute = z.object({
  provider: z.enum(AI_PROVIDER_IDS).nullable(),
  key: z.string().nullable(),
  hint: z.string().nullable(),
  model: z.string().nullable(),
});
export type StoredRoute = z.infer<typeof storedRoute>;

/** The routes column, each entry read alone so one that no longer parses is dropped rather than failing the rest. */
export function readRoutes(value: unknown): Partial<Record<"search" | "voice" | AiWork, StoredRoute>> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Partial<Record<"search" | "voice" | AiWork, StoredRoute>> = {};
  for (const part of ["search", "voice", ...AI_WORKS] as const) {
    const parsed = storedRoute.safeParse((value as Record<string, unknown>)[part]);
    if (parsed.success) out[part] = parsed.data;
  }
  return out;
}
