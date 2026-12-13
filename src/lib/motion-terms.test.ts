import { describe, expect, it } from "vitest";

import { blocksEn } from "@/lib/admin-messages/blocks.en";
import { blocksNb } from "@/lib/admin-messages/blocks.nb";
import {
  BACKGROUND_EFFECTS,
  ENTER_EFFECTS,
  GRADIENT_STYLES,
  HOVER_EFFECTS,
  MOTION_DISTANCES,
  MOTION_EASES,
  MOTION_INTENSITIES,
  MOTION_SPEEDS,
  MOTION_STARTS,
  PART_CURSORS,
  SCROLL_EFFECTS,
} from "@/lib/motion";
import { MOTION_HINTS } from "@/lib/motion-hints";

/**
 * The motion library's words in the builder (`useTerm`, `useHint` in motion-fields.tsx). English hands none: the library's own English is
 * shown where a language has no word, which keeps the builder's words within their budget. So the type no longer holds Norwegian to
 * English's keys, and this does: a word for every name, group and setting, and a hint for every effect by its list and name.
 */
const LISTS = { enter: ENTER_EFFECTS, hover: HOVER_EFFECTS, scroll: SCROLL_EFFECTS, background: BACKGROUND_EFFECTS, gradient: GRADIENT_STYLES } as Record<
  string,
  Record<string, { label: string; group?: string }>
>;
/** The settings' choices, and a part's cursors (D968) with the site's, which the Motion tab offers first. */
const SETTINGS = [MOTION_STARTS, MOTION_SPEEDS, MOTION_DISTANCES, MOTION_EASES, MOTION_INTENSITIES, { ...PART_CURSORS, site: "The site's" }] as Record<
  string,
  string
>[];

const effects = Object.entries(LISTS).flatMap(([list, entries]) =>
  Object.entries(entries).map(([id, entry]) => ({ key: `${list}.${id}`, ...entry, hint: (MOTION_HINTS as Record<string, string>)[`${list}.${id}`] })),
);

describe("the motion library's words", () => {
  it("are handed in English as none: the library's own English is shown", () => {
    expect(blocksEn.motion.terms).toEqual({});
    expect(blocksEn.motion.hints).toEqual({});
  });

  it("have a Norwegian word for every effect's name and group, and every setting", () => {
    const terms = blocksNb.motion.terms as Record<string, string>;
    const words = new Set([...effects.flatMap((e) => (e.group ? [e.label, e.group] : [e.label])), ...SETTINGS.flatMap((s) => Object.values(s))]);
    expect([...words].filter((word) => !terms[word]?.trim())).toEqual([]);
  });

  it("have a Norwegian hint for every effect, by its list and name, and none for an effect that is gone", () => {
    const hints = blocksNb.motion.hints as Record<string, string>;
    expect(effects.filter((e) => !hints[e.key]?.trim()).map((e) => e.key)).toEqual([]);
    const known = new Set(effects.map((e) => e.key));
    expect(Object.keys(hints).filter((key) => !known.has(key))).toEqual([]);
  });

  it("have an English hint for every effect, beside the catalogue the canvas carries", () => {
    expect(effects.filter((e) => !e.hint?.trim()).map((e) => e.key)).toEqual([]);
    expect(Object.keys(MOTION_HINTS).sort()).toEqual(effects.map((e) => e.key).sort());
  });

  it("keep hints out of the terms, which are looked up by short English words", () => {
    const terms = blocksNb.motion.terms as Record<string, string>;
    const hintsInEnglish = new Set(effects.map((e) => e.hint));
    expect(Object.keys(terms).filter((key) => hintsInEnglish.has(key))).toEqual([]);
  });
});
