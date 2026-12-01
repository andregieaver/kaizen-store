/**
 * The PIM mapper's prompt (D925): its words and options alone, with no import of the mapping engine, so the prompt versions and the eval
 * (`src/server/prompt-versions.ts`, which many routes reach) carry these few lines and not the engine. What is asked and how the answer is
 * read are in `src/lib/field-mapping-ai.ts`. Field names and samples are outside text: the system prompt carries `UNTRUSTED_TEXT`.
 */
import { UNTRUSTED_TEXT } from "./prompt-safety";

/** How the question is asked: a short answer, at a low effort; the server and the eval use the same. */
export const MAPPING_OPTIONS = { maxTokens: 1500, reasoningEffort: "low" as const, timeoutMs: 45_000 };

export type AskedField = { id: string; name: string; level: "product" | "variant"; type: string; samples: string[] };
export type Place = { id: string; words: string };

const SYSTEM = [
  "You place the fields of a product information system into a web shop's product data.",
  "For each field you are given, choose the one place in the list where its values belong, or \"none\" when no place fits. A field may only go to a place whose meaning matches its name and its samples. Never place two fields in the same place unless it is \"option\" (a choice between variants, such as colour or size) or \"none\".",
  "Choose only ids from the list. There is no place for a price: a price field is \"none\".",
  'Answer with JSON only: {"answers":[{"field":"<field id>","target":"<place id>"}]}, one answer for each field.',
].join("\n");

/** The question: the places and the fields as data in the user's message. */
export function mappingMessages(asked: readonly AskedField[], places: readonly Place[]): { role: "system" | "user"; content: string }[] {
  return [
    { role: "system", content: `${SYSTEM}\n${UNTRUSTED_TEXT}` },
    { role: "user", content: JSON.stringify({ places, fields: asked }) },
  ];
}
