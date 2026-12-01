/**
 * The model's closed question for the fields code could not place (D925, D451 §6.2 step 3), pure: which of a closed list of places each
 * remaining field of a PIM (or a file) belongs to, or none. The model names a place and nothing else: it never writes, converts or fills
 * a value, and is never offered a price. Field names and sample values are outside text, so the system prompt carries `UNTRUSTED_TEXT`,
 * samples are cut short with emails and phone numbers replaced by their shape, and the answer is read through `parseModelAnswer()`,
 * which refuses the whole answer for a place outside the list. Versioned in `src/server/prompt-versions.ts` (`pim`), with an eval case.
 */
import { checkMapping, conversionsFor, parseModelAnswer, parseTargetId, type Mapping, type SourceField, type SourceProduct, type SourceValue } from "./field-mapping";
import type { ProductCsvContext } from "./product-csv";
import { MAPPING_OPTIONS, mappingMessages, type AskedField, type Place } from "./field-mapping-prompt";
import { parseModelJson } from "./query-understanding";

export { MAPPING_OPTIONS, mappingMessages, type AskedField, type Place };

/** Samples per field, their length, and the most fields one question asks about. */
export const SAMPLES_PER_FIELD = 3;
export const SAMPLE_MAX = 80;
export const FIELDS_PER_QUESTION = 60;

/** A sample as the model may see it: an email or a phone number as its shape, at most `SAMPLE_MAX` characters. */
export function maskSample(text: string): string {
  return text
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, (m) => `${m[0]}…@….${m.split(".").pop()}`)
    .replace(/\+?\d[\d\s().-]{6,}\d/g, (m) => m.replace(/\d/g, "9"))
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, SAMPLE_MAX);
}

const textOf = (v: SourceValue | undefined): string =>
  v === null || v === undefined ? "" : typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : Array.isArray(v) ? v.join(", ") : (Object.values(v).find((x) => typeof x === "string" && x.trim() !== "") ?? "");

/** The fields to ask about, with their names and a few masked samples from the products read. */
export function askedFields(fields: readonly SourceField[], products: readonly SourceProduct[], ids: readonly string[]): AskedField[] {
  const values = (f: SourceField) =>
    products.flatMap((p) => (f.level === "product" ? [p.values[f.id]] : p.variants.map((v) => v.values[f.id]))).map(textOf).filter((t) => t.trim() !== "");
  return ids
    .slice(0, FIELDS_PER_QUESTION)
    .flatMap((id) => {
      const f = fields.find((x) => x.id === id);
      if (!f) return [];
      const name = typeof f.label === "string" ? f.label : (f.label.en ?? Object.values(f.label)[0] ?? f.id);
      return [{ id: f.id, name: maskSample(name), level: f.level, type: f.type, samples: [...new Set(values(f).map(maskSample))].slice(0, SAMPLES_PER_FIELD) }];
    });
}

/** The model's reply read: for each field asked about, one place from the list, or nothing when the reply is not an answer. */
export function readMappingReply(text: string, asked: readonly AskedField[], places: readonly Place[]): Record<string, string> {
  const read = parseModelAnswer(parseModelJson(text), asked.map((f) => f.id), places.map((p) => p.id));
  return read.ok ? read.answers : {};
}

/**
 * The model's answers laid on a mapping, one at a time: a place it named is added only when the mapping still passes `checkMapping()` with
 * it (a place already given, a fourth choice or a kind that does not fit is left out), as inRiver's and marked `placedBy: "model"`.
 */
export function placeAnswers(mapping: Mapping, answers: Readonly<Record<string, string>>, fields: readonly SourceField[], ctx: ProductCsvContext): { mapping: Mapping; placed: string[] } {
  let current = mapping;
  const placed: string[] = [];
  for (const [fieldId, id] of Object.entries(answers)) {
    const field = fields.find((f) => f.id === fieldId);
    const target = parseTargetId(id);
    if (!field || !target || target.kind === "none" || current.rows.some((r) => r.source === fieldId)) continue;
    const convert = conversionsFor(field, target);
    const next: Mapping = { ...current, rows: [...current.rows, { source: fieldId, target, owner: "source", placedBy: "model", ...(convert.length ? { convert } : {}) }] };
    if (checkMapping(next, fields, ctx).length > checkMapping(current, fields, ctx).length) continue;
    current = next;
    placed.push(fieldId);
  }
  return { mapping: current, placed };
}
