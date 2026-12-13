import type { ClickAction, PartClick, PartMotion, PartStates, StateLook } from "./motion";
import { lean, tidy } from "./motion-edit";
import { pageParts, type PageBlock, type PageColumn, type PageRow } from "./page-content";
import { partKind, partsIn, type Styled } from "./page-rows";

/**
 * The builder's edits of a part's interactions (D966, `PartStates`, `PartClick`): what "When clicked" offers, read back from the click a part
 * has, and the looks a part takes while pointed at or switched on. Pure, so the panel (`interaction-fields.tsx`) only draws them.
 */

/** "When clicked", as Homer reads it: nothing, show or hide a part, switch its own look, scroll to a part, play an entrance again. */
export const CLICK_INTENTS = ["none", "reveal", "look", "scroll", "replay"] as const;
export type ClickIntent = (typeof CLICK_INTENTS)[number];
/** Which intents act on another part, chosen from the page. */
export const INTENT_NEEDS_PART: readonly ClickIntent[] = ["reveal", "scroll"];

/** The look a part switches to when "Switch its look" is chosen and it has none yet: a little larger, lifted by a shadow. */
export const DEFAULT_ON_LOOK: StateLook = { scale: 105, shadow: "lg" };

export function clickIntent(click: PartClick | undefined): ClickIntent {
  if (!click) return "none";
  if (click.do === "scroll") return "scroll";
  if (click.do === "replay") return "replay";
  return click.to ? "reveal" : "look";
}

/** States with nothing in them are none. */
function tidyStates(states: PartStates | undefined): PartStates | undefined {
  if (!states) return undefined;
  const next = lean(states);
  return Object.keys(next).length > 0 ? next : undefined;
}

const withStates = (motion: PartMotion | undefined, states: PartStates | undefined): PartMotion | undefined =>
  tidy({ ...motion, states: tidyStates(states) });

/**
 * The motion with its click set from an intent and, where the intent needs one, the part it acts on (`to`). Without that part the click
 * is taken away until one is chosen. Showing or hiding keeps whether each click shows and hides, only shows or only hides.
 */
export function setClick(motion: PartMotion | undefined, intent: ClickIntent, to?: string): PartMotion | undefined {
  const current = motion?.click;
  let click: PartClick | undefined;
  switch (intent) {
    case "none":
      click = undefined;
      break;
    case "look":
      click = { do: "toggle" };
      break;
    case "replay":
      click = to ? { do: "replay", to } : { do: "replay" };
      break;
    case "reveal": {
      const keep: ClickAction = current && clickIntent(current) === "reveal" ? current.do : "toggle";
      click = to ? { do: keep, to } : undefined;
      break;
    }
    case "scroll":
      click = to ? { do: "scroll", to } : undefined;
      break;
  }
  const next = tidy({ ...motion, click });
  // A part that switches its own look needs a look to switch to.
  if (intent === "look" && !motion?.states?.on) return withStates(next, { ...next?.states, on: DEFAULT_ON_LOOK });
  return next;
}

/** Whether each click shows and hides the part, only shows it, or only hides it. */
export function setRevealDo(motion: PartMotion | undefined, action: "toggle" | "show" | "hide"): PartMotion | undefined {
  const click = motion?.click;
  if (!click?.to || clickIntent(click) !== "reveal") return motion;
  return tidy({ ...motion, click: { do: action, to: click.to } });
}

/** Changes one look: a value of undefined takes that setting away, and a look with nothing left is none. */
export function setLook(motion: PartMotion | undefined, which: "hover" | "on", patch: Partial<StateLook>): PartMotion | undefined {
  const look = lean({ ...motion?.states?.[which], ...patch });
  return withStates(motion, { ...motion?.states, [which]: Object.keys(look).length > 0 ? look : undefined });
}

export function setHidden(motion: PartMotion | undefined, hidden: boolean): PartMotion | undefined {
  return withStates(motion, { ...motion?.states, hidden: hidden ? true : undefined });
}

export function setStartOn(motion: PartMotion | undefined, on: boolean): PartMotion | undefined {
  return withStates(motion, { ...motion?.states, startOn: on ? true : undefined });
}

/** A group's name as it may be kept (letters, digits, - and _); none when nothing is left. */
export function setGroup(motion: PartMotion | undefined, group: string): PartMotion | undefined {
  const name = group.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
  return withStates(motion, { ...motion?.states, group: name || undefined });
}

type Part = PageRow | PageColumn | PageBlock;
type PartKind = Styled["kind"];

/** A part the click can act on, for the picker: its place on the page, counted from 1 (row 2, its column 1). */
export type ClickTarget = { id: string; kind: PartKind; row: number; column?: number; part: Part };

/** Every part of the page but `self` and what it holds, in page order: those a click on `self` may act on. */
export function clickTargets(rows: PageRow[], self: string): ClickTarget[] {
  const inside = new Set<string>();
  const own = pageParts(rows).find((part) => part.id === self);
  if (own) for (const part of partsIn(own)) inside.add(part.id);
  const targets: ClickTarget[] = [];
  rows.forEach((row, r) => {
    for (const part of partsIn(row)) {
      if (inside.has(part.id)) continue;
      const column = row.columns.findIndex((c) => c === part || partsIn(c).includes(part));
      targets.push({ id: part.id, kind: partKind(part), row: r + 1, ...(column >= 0 && { column: column + 1 }), part });
    }
  });
  return targets;
}

/** The parts whose click acts on the part `id`. */
export const clicksOn = (rows: PageRow[], id: string): Part[] => pageParts(rows).filter((part) => part.motion?.click?.to === id);
