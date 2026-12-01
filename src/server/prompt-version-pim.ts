import "server-only";

import { mappingMessages, type AskedField, type Place } from "@/lib/field-mapping-prompt";

import { promptHash } from "./prompt-versions";

/**
 * The PIM mapper's prompt version (D925), beside the others of `prompt-versions.ts` but in a file of its own: only the eval imports it, so
 * the routes that reach the prompt versions through the AI's shared code do not carry the mapper's prompt.
 */

/** The PIM mapper's closed question for the case's fields and places. */
export function fixedPimMessages(script: { fields: AskedField[]; places: Place[] }): { role: "system" | "user"; content: string }[] {
  return mappingMessages(script.fields, script.places);
}

let version: string | null = null;

/** The PIM mapper's version: its system prompt and the framing of one fixed field and place. */
export function pimPromptVersion(): string {
  version ??= promptHash(
    fixedPimMessages({ fields: [{ id: "EvalField", name: "Eval field", level: "product", type: "text", samples: ["Eval sample"] }], places: [{ id: "none", words: "Not used" }] })
      .map((m) => m.content)
      .join("\n"),
  );
  return version;
}
