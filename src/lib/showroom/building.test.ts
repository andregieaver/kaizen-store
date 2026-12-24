import { describe, expect, it } from "vitest";

import { roomChoices } from "../showroom";
import type { ShowroomLook } from "../showroom-choices";
import { arrival, leafOf } from "./arrival";
import type { Screen } from "./arrival";
import { litRoom } from "./light-map";
import { jobOf } from "./light-job";
import { looseOf, MARK_KINDS, marksOf, platesAmong } from "./marks";
import { glazingOf, hangingOf, hungWorks, openingOptions } from "./opening";
import { PHOTO_FRAGMENT } from "./photo-shaders";
import { signOf } from "./signs";
import { breaksOf, solidRoom, type Stuff } from "./solid";
import { tracesOf } from "./worn";

/** The details of a real building (D1080): a room has them as it comes, and an owner who switches them off has not one of them left, in the light either, with the rest of the room as it was. */

const SIZES: readonly [number, number][] = [[0.5, 0.75], [0.4, 0.6], [1.2, 0.8], [0.9, 0.9], [0.3, 0.4]];
const worksOf = (count: number) => Array.from({ length: count }, (_, i) => ({ width: SIZES[i % 5][0], height: SIZES[i % 5][1] }));
function opened(count: number, look: ShowroomLook) {
  const works = worksOf(count), options = openingOptions({ works, options: roomChoices(look, count) });
  const { shown, items } = hungWorks(works, options), plan = hangingOf(items, options, glazingOf(options));
  return { plan, options, solid: solidRoom(plan, shown.map(({ width, height }) => ({ width, height, bare: false })), options) };
}
const LOOKS: [string, number, ShowroomLook][] = [
  ["one room", 5, {}],
  ["two rooms", 16, { passage: "black" }],
  ["labels under the works and a painted passage", 20, { plaques: "below", passage: "painted" }],
  ["a mirror over it", 7, { ceiling: "mirror", passage: "none" }],
  ["windows and blinds", 9, { garden: true, cornerWest: true, blinds: "vertical", passage: "none" }],
];
const WIDE: Screen = { width: 1440, height: 810, focal: 405 / Math.tan((21 * Math.PI) / 180) };
const OWN = [17, 91] as const;

describe("the details of a real building", () => {
  it.each(LOOKS)("are there as a room comes, and none of them once they are switched off: %s", (_, count, look) => {
    const [as, without] = [opened(count, look), opened(count, { ...look, building: false })];
    const many = ({ solid }: typeof as, stuff: Stuff) => solid.sheets.filter((sheet) => sheet.stuff === stuff).length;
    // As it comes: what is screwed on, the dark under the service door, and the pipes at least.
    expect(platesAmong(as.solid.sheets, "socket").length).toBeGreaterThan(0);
    expect(leafOf(as.plan, as.options.plaques) !== null).toBe(many(as, "gap") > 0);
    expect(breaksOf(as.plan, as.options).length).toBeGreaterThan(0);

    expect(leafOf(without.plan, without.options.plaques)).toBeNull();
    expect(breaksOf(without.plan, without.options)).toEqual([]);
    for (const stuff of ["gap", "slot"] as const) expect(many(without, stuff), stuff).toBe(0);
    // Blinds hang from a rail of the same white plastic, and a lamp that is switched off has a dark lens: what is left of both is theirs alone.
    const blinds = without.solid.sheets.some(({ stuff }) => stuff === "blind");
    expect(many(without, "plate") > 0).toBe(blinds);
    expect(platesAmong(without.solid.sheets, "socket")).toEqual([]);
    expect(without.solid.sheets.filter(({ stuff, o, fine }) => stuff === "rubber" && fine > 0 && o[1] > without.plan.rooms[0].h - 0.05 && o[1] < without.plan.rooms[0].h)).toEqual([]);
    expect(signOf(litRoom(without.solid).pieces)).toBeNull();
    // The works hang where they hung, with a lamp each, and the skirting and the rail stay.
    expect(without.solid.works).toEqual(as.solid.works);
    expect(without.solid.spots.filter(({ power }) => power > 0)).toHaveLength(as.solid.spots.filter(({ power }) => power > 0).length);
    for (const stuff of ["seat", "work", "card", "pane", "strip", "metal", "wall"] as const) expect(many(without, stuff) > 0, stuff).toBe(many(as, stuff) > 0);
    // Nothing runs up a wall, nobody's hands were at a switch, and the wall is closed where the door was.
    const loose = looseOf(without.plan, without.options.plaques, OWN, platesAmong(without.solid.sheets, "socket"));
    expect(loose).toEqual(without.plan.rooms.map(() => null));
    const marks = marksOf(without.plan, without.options.plaques, OWN, platesAmong(without.solid.sheets, "switch"), false, loose);
    expect(marks.every(({ kind }) => MARK_KINDS[kind].name !== "touched")).toBe(true);
    if (!without.plan.passage) expect(tracesOf(without.plan, without.options.plaques, OWN).every(({ kind }) => kind !== "hands")).toBe(true);
    if (!without.plan.passage) expect(without.solid.sheets.filter(({ stuff, cut }) => stuff === "wall" && cut)).toEqual([]);
  });

  it("leaves whoever comes in to the works: nothing is looked for that is not there", () => {
    for (const [, count, look] of LOOKS) {
      const { plan, options } = opened(count, { ...look, building: false });
      expect(arrival(plan, WIDE, undefined, leafOf(plan, options.plaques))).toEqual(arrival(plan, WIDE));
    }
  });

  it("is another room to the tracer, and the same one again when they are back", () => {
    const written = (look: ShowroomLook, count = 6) => JSON.stringify(jobOf(worksOf(count), roomChoices(look, count)), (_, value) => (ArrayBuffer.isView(value) ? Array.from(value as Float32Array) : value));
    const own = written({});
    expect(written({ building: false })).not.toBe(own);
    expect(written({ building: false }).length).toBeLessThan(own.length);
    expect(written({ building: undefined })).toBe(own);
  });

  it("holds for what is only drawn: the lids in the ceiling and the boxes in the floor", () => {
    expect(PHOTO_FRAGMENT.includes("if (!uFitted || abs(p.y - uHigh.y) > 0.01) return;")).toBe(true);
    expect(PHOTO_FRAGMENT.includes("if (SMALL && near && uFitted) boxIn(")).toBe(true);
  });
});
