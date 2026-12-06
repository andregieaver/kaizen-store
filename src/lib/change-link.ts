import { reportOfResult } from "./report-link";

/**
 * What an AI manager's tool changed, as the chat shows it after the answer (code review step 2.16, FA7): the page's place in the admin and,
 * where the change kept a version, the two versions an *Undo* needs. Read from the tool's own answer only, in the shapes the tool writes
 * (`editorLink()` and two version ids of `edit_page`), so the *Changed* line never opens an address, and never restores a version, the
 * model wrote.
 */

export type TrailChange = {
  /** The changed page's editor in the admin. */
  href: string;
  /** The page's version before the change and the one the change kept: Undo puts `before` back while `after` is still the newest. */
  undo?: { before: string; after: string };
  /** Set once the person took the change back. */
  undone?: true;
};

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const EDITOR = new RegExp(`^/admin/[a-z0-9][a-z0-9-]*/(pages|articles)/(${UUID})$`, "i");
const VERSION = new RegExp(`^${UUID}$`, "i");

/** The tools whose answers say what they changed. */
const CHANGING: ReadonlySet<string> = new Set(["edit_page"]);

/** The page and its type an editor's address names, or nothing for any other address. */
export function pageOfChange(href: string): { page: string; type: "page" | "article" } | null {
  const match = EDITOR.exec(href);
  return match ? { page: match[2], type: match[1] === "articles" ? "article" : "page" } : null;
}

/** What a tool call's answer says it changed, or nothing: a tool that changes nothing, a call that failed, an answer of another shape. */
export function changeOfResult(name: string, result: unknown): TrailChange | undefined {
  if (!CHANGING.has(name) || !result || typeof result !== "object" || !("result" in result)) return undefined;
  const answer = (result as { result: unknown }).result;
  if (!answer || typeof answer !== "object") return undefined;
  const { editor, versions } = answer as { editor?: unknown; versions?: unknown };
  if (typeof editor !== "string" || !pageOfChange(editor)) return undefined;
  const { before, after } = (versions && typeof versions === "object" ? versions : {}) as { before?: unknown; after?: unknown };
  const undo = typeof before === "string" && typeof after === "string" && VERSION.test(before) && VERSION.test(after) && before !== after;
  return { href: editor, ...(undo ? { undo: { before, after } } : {}) };
}

/** One call of a turn as the conversation keeps it. */
export type ToolTrail = {
  name: string;
  ok: boolean;
  /** A report run_report answered (D346): its page's address, made by the tool, never the model; the panel offers *Save as report*. */
  report?: string;
  /** What a call changed without a yes: its page's editor and the versions an Undo needs, made by the tool, never the model. */
  changed?: TrailChange;
};

/** A call's entry in the trail, from its name and the tool's own answer. */
export function trailEntry(name: string, result: unknown): ToolTrail {
  const report = reportOfResult(name, result);
  const changed = changeOfResult(name, result);
  const ok = !(result && typeof result === "object" && "error" in result);
  return { name, ok, ...(report ? { report } : {}), ...(changed ? { changed } : {}) };
}
