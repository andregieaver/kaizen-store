import { describe, expect, it } from "vitest";

import { FRAMES, outerSize, planHanging } from "./hanging";
import type { Pair, Triple } from "./options";
import { farSlats } from "./rays";
import { litRoom } from "./light-map";
import { HALVES } from "./glsl/flanks";
import { FLANK_FRAGMENT, PHOTO_FRAGMENT } from "./photo-shaders";
import { asHung, flanksOf, JOINT, OFF, ownSlats, PANEL, PARTS, slatsAmong } from "./slats";
import { JAMB, SKIRT, SLAT, SLOT, solidRoom } from "./solid";
import type { Sheet } from "./solid";

/** The oak slats of a passage (D1080): what is each one's own. */

const COUNT = 56, MORE = 0.18;
const sides = ownSlats(COUNT, MORE);
const level = ([r, g, b]: Triple) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const mean = (all: number[]) => all.reduce((sum, v) => sum + v, 0) / all.length;

describe("the passage's oak slats", () => {
  it("are on the whole just as light as their light was worked out with, on each side and overhead", () => {
    expect(sides).toHaveLength(3);
    for (const slats of sides) {
      expect(slats).toHaveLength(COUNT);
      for (const c of [0, 1, 2]) expect(mean(slats.map(({ tone }) => tone[c]))).toBeCloseTo(1, 9);
    }
  });

  it("are none like the next: most a little lighter or darker than the lining, a few by a lot, and none like paint or coal", () => {
    for (const slats of sides) {
      const levels = slats.map(({ tone }) => level(tone));
      const off = Math.sqrt(mean(levels.map((v) => (v - 1) ** 2)));
      expect(off).toBeGreaterThan(0.06);
      expect(off).toBeLessThan(0.14);
      expect(Math.min(...levels)).toBeGreaterThan(0.66);
      expect(Math.max(...levels)).toBeLessThan(1.5);
      expect(mean(levels.slice(1).map((v, i) => Math.abs(v - levels[i])))).toBeGreaterThan(0.08);
      expect(new Set(slats.map(({ luck }) => luck)).size).toBe(COUNT);
    }
  });

  it("hang in panels two feet broad, each side's joints at places of their own", () => {
    const joints = sides.map((slats) => slats.flatMap(({ inPanel }, k) => (inPanel === 0 && k > 0 ? [k] : [])));
    for (const at of joints) {
      expect(at.length).toBeGreaterThanOrEqual(4);
      at.slice(1).forEach((k, i) => expect(k - at[i]).toBe(PANEL));
      // Nobody hangs a panel of one or two slats.
      expect(at[0]).toBeGreaterThan(4);
      expect(COUNT - at.at(-1)!).toBeGreaterThan(4);
    }
    expect(new Set(joints.map(([first]) => first)).size).toBe(3);
  });

  it("come in panels one can tell apart by their tone from across the room", () => {
    // Left and right: overhead there are only the boards across the mouths.
    for (const slats of sides.slice(0, 2)) {
      const panels = new Map<number, number[]>();
      let panel = 0;
      slats.slice(1, -1).forEach(({ tone, inPanel }) => panels.set((panel += inPanel === 0 ? 1 : 0), [...(panels.get(panel) ?? []), level(tone)]));
      const means = [...panels.values()].filter((one) => one.length > 3).map(mean);
      expect(Math.max(...means) / Math.min(...means)).toBeGreaterThan(1.08);
      expect(Math.max(...means) / Math.min(...means)).toBeLessThan(1.35);
    }
  });

  it("have a pale edge of sapwood only here and there, and no broader than half a slat", () => {
    const some = sides.flat().filter(({ sapwood }) => sapwood > 0);
    expect(some.length).toBeGreaterThan(COUNT * 3 * 0.03);
    expect(some.length).toBeLessThan(COUNT * 3 * 0.2);
    for (const { sapwood } of some) expect(sapwood).toBeLessThan(0.017);
  });

  it("are here and there of two lengths, which meet where one sees it, at heights of their own; on the whole a side is no lighter or darker for it", () => {
    const { above, high } = (([, less, more, spread]) => ({ above: (luck: number) => Number(less) + Number(more) * ((Number(spread) * luck) % 1), high: 2.46 }))(/own\.rgb \* \(([\d.]+) \+ ([\d.]+) \* fract\(([\d.]+) \* luck\)\)/.exec(PHOTO_FRAGMENT)!);
    for (const slats of sides) {
      const two = slats.filter(({ joint }) => joint > 0);
      expect(two.length).toBeGreaterThan(COUNT / 12);
      expect(two.length).toBeLessThan(COUNT / 3);
      expect(new Set(two.map(({ joint }) => joint)).size).toBe(two.length);
      expect([slats[0].joint, slats[COUNT - 1].joint]).toEqual([0, 0]);
      for (const { joint, luck, sapwood } of two) {
        expect(joint).toBeGreaterThanOrEqual(JOINT.from - 0.01);
        expect(joint).toBeLessThan(JOINT.to + 0.02);
        // The shader finds its chance number behind the point of the height it is told.
        expect((100 * joint) % 1).toBeCloseTo(luck, 9);
        expect(Math.abs(above(luck) - 1)).toBeLessThanOrEqual(JOINT.off + 1e-9);
        expect(sapwood).toBeLessThan(0);
      }
      expect(mean(slats.map(({ tone, joint, luck }) => tone[1] * (joint > 0 ? 1 + ((high - joint) / high) * (above(luck) - 1) : 1)))).toBeCloseTo(1, 1.7);
    }
  });

  it("are told a little lighter and darker along their length too, by a pattern whose mean is a half, near by and from afar alike", () => {
    const own = PHOTO_FRAGMENT.slice(PHOTO_FRAGMENT.indexOf("vec4 ownOak(")), [, least, more, stretch] = /own\.rgb \*= ([\d.]+) \+ ([\d.]+) \* textureLod\(uPlaster, vec2\(([\d.]+) \* along, luck\), 3\.0\)\.b;/.exec(own)!.map(Number);
    expect(least + more / 2).toBeCloseTo(1, 9);
    // Twice as strong it looked like dirt sprayed over the lining. Its swells come nine to the pattern: half an arm's length each, for shorter ones were blots.
    expect(more).toBeLessThan(0.6);
    expect(1 / 9 / stretch).toBeGreaterThan(0.5);
    for (const from of ["vec3 oakAfar(", "void slatFace("]) expect(PHOTO_FRAGMENT.slice(PHOTO_FRAGMENT.indexOf(from)).split("\n}")[0]).toContain("ownOak(");
  });

  it("hang as a fitter left them: none far off its place, two or three loose, and where two panels meet a gap of its own", () => {
    for (const slats of sides) {
      const inner = slats.slice(1, -1);
      for (const { edges: [a, b], out, turn, lean, ends } of inner) {
        expect(Math.abs(b - a - SLAT.wide)).toBeLessThanOrEqual(OFF.broad);
        expect(Math.abs(a + b) / 2).toBeLessThanOrEqual(OFF.panel + OFF.own + OFF.short / 2);
        expect(Math.abs(out)).toBeLessThanOrEqual(OFF.loose);
        expect(Math.abs(lean)).toBeLessThanOrEqual(OFF.lean);
        expect(Math.abs(turn)).toBeLessThanOrEqual(OFF.turn);
        // Its foot never touches the floor, nor its top the slot's lid: a third of the gap down there at most goes to the saw.
        for (const off of ends) expect(Math.abs(off)).toBeLessThan(Math.min(SLAT.clear / 3, SLOT.high - SLOT.top));
      }
      // One in six stands a hair proud of the others or behind them, as one sees them hang.
      const loose = inner.filter(({ out }) => Math.abs(out) === OFF.loose).length;
      expect(loose).toBeGreaterThan(COUNT / 12);
      expect(loose).toBeLessThan(COUNT / 3);
      const off = (k: number) => Math.abs(SLAT.wide + slats[k].edges[0] - slats[k - 1].edges[1]);
      const joints = slats.flatMap(({ inPanel }, k) => (inPanel === 0 && k > 0 ? [off(k)] : []));
      // Where two panels meet the gap is wider on the whole, by a seventh of what the others have, and never closes.
      const open = slats.flatMap(({ inPanel, edges }, k) => (inPanel === 0 && k > 1 && k < COUNT - 1 ? [SLAT.gap + SLAT.wide + edges[0] - slats[k - 1].edges[1]] : []));
      expect(mean(open)).toBeGreaterThan(SLAT.gap * 1.08);
      expect(Math.min(...open)).toBeGreaterThan(SLAT.gap * 0.9);
      const others = slats.flatMap(({ inPanel }, k) => (inPanel > 0 && k > 1 && k < COUNT - 1 ? [off(k)] : []));
      expect(Math.max(...joints)).toBeGreaterThan(0.0008);
      expect(Math.max(...others)).toBeLessThanOrEqual(2 * OFF.own + OFF.broad + OFF.short / (PANEL - 1));
      // One sees where a panel ends by its slats' feet, and hardly where one of its slats does.
      const step = (k: number) => Math.abs(slats[k].ends[0] - slats[k - 1].ends[0]);
      const [between, within] = [true, false].map((first) => slats.flatMap(({ inPanel }, k) => (k > 1 && k < COUNT - 1 && (inPanel === 0) === first ? [step(k)] : [])));
      expect(Math.max(...between)).toBeGreaterThan(0.0015);
      expect(Math.max(...within)).toBeLessThan(0.0013);
    }
    expect([-1, 1].map((way) => sides.flat().some(({ out }) => out === way * OFF.loose))).toEqual([true, true]);
    // No two gaps are quite as wide, a millimetre more or less, and no two slats lie in quite one plane: beside one that is turned to the left stands one that is turned to the right.
    for (const slats of sides) {
      const gaps = slats.slice(2, -1).map(({ edges }, i) => SLAT.gap + SLAT.wide + edges[0] - slats[i + 1].edges[1]), turns = slats.slice(1, -1).map(({ turn }) => turn);
      expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(0.002);
      expect(Math.min(...gaps)).toBeGreaterThan(0.6 * SLAT.gap);
      expect(turns.filter((turn, i) => i > 0 && turn * turns[i - 1] < 0).length).toBeGreaterThan(turns.length / 4);
    }
  });

  const roomWith = (passage: "slats" | "black") => {
    const works = Array.from({ length: 4 }, () => ({ width: 0.5, height: 0.7, bare: false }));
    const plan = planHanging(works.map(({ width, height }) => outerSize(width, height, FRAMES.black)), { rooms: 2 });
    return { plan, solid: solidRoom(plan, works, { frames: "black", passage, plaques: "beside" }) };
  };
  /** From where to where a piece reaches, along each axis. */
  const spans = ({ o, u, v }: Pick<Sheet, "o" | "u" | "v">) => [0, 1, 2].map((axis): Pair => {
    const at = [0, 1].flatMap((s) => [0, 1].map((t) => o[axis] + s * u[axis] + t * v[axis]));
    return [Math.min(...at), Math.max(...at)];
  });

  it("are drawn within a hair of where their light was worked out, and none stands in another or out into the way", () => {
    const { plan, solid: { sheets } } = roomWith("slats");
    const straight = sheets.filter(({ stuff }) => stuff === "slat"), hung = asHung(sheets).filter(({ stuff }) => stuff === "slat"), count = slatsAmong(straight);
    expect(asHung(sheets)).toHaveLength(sheets.length);
    expect(count).toBeGreaterThan(40);
    hung.forEach((piece, i) => {
      const [now, then] = [spans(piece).flat(), spans(straight[i]).flat()], k = Math.floor(i / PARTS);
      now.forEach((v, j) => expect(Math.abs(v - then[j])).toBeLessThan(k === 0 || k >= count - 1 ? 1e-9 : j === 2 || j === 3 ? SLAT.clear / 3 : 0.003));
      expect(piece.at).toEqual(straight[i].at);
    });
    for (const front of [0, 3]) for (let k = 1; k < count; k += 1) expect(spans(hung[k * PARTS + front])[2][0] - spans(hung[(k - 1) * PARTS + front])[2][1]).toBeGreaterThan(0.009);
    expect(Math.min(...hung.slice(0, count * PARTS).map((piece) => Math.min(...spans(piece)[0].map(Math.abs))))).toBeGreaterThanOrEqual(plan.passage!.x / 2 - JAMB.out - 1e-9);
  });

  it("end at each mouth in a jamb of solid oak, which stands before the wall and leaves no plaster and no gap to be seen", () => {
    const { plan, solid } = roomWith("slats");
    const { x, h, south, north } = plan.passage!, [inner, under] = [x / 2 - JAMB.out, h - JAMB.out], [outer, over] = [inner + JAMB.wide, under + JAMB.wide];
    const oak = solid.sheets.filter(({ stuff }) => stuff === "slat"), count = slatsAmong(oak), near = (values: readonly number[]) => values.map((v) => expect.closeTo(v, 9));
    for (const [m, wall, way] of [[0, north, -1], [1, south, 1]]) {
      const edge = wall + way * JAMB.proud, upright = oak.slice(m * (count - 1) * PARTS, (m * (count - 1) + 1) * PARTS).map(spans), rest = oak.slice((count + m) * PARTS, (count + m + 1) * PARTS).map(spans);
      const deep = (z: Pair) => (way < 0 ? z : [z[1], z[0]]);
      // The boards run from there past the first slat's own place; the upright ones from the floor to the one that lies across them, close on one side and a millimetre open on the other.
      for (const [i, face] of [upright[0], upright[3], rest[0]].entries()) {
        expect(deep(face[2])[0]).toBeCloseTo(edge, 9);
        expect(way * (wall - deep(face[2])[1])).toBeGreaterThan(0.15);
        expect(face[0]).toEqual(near([[-inner, -inner], [inner, inner], [-outer, outer]][i]));
        expect(face[1]).toEqual(near([[JAMB.foot, under - JAMB.open[0]], [JAMB.foot, under - JAMB.open[1]], [under, under]][i]));
      }
      expect(JAMB.open[0] - JAMB.open[1]).toBeGreaterThan(0.0005);
      // Seen from the room all three are as broad, and end in one corner: a board that stood out past the other looked cut out and laid on.
      for (const face of [upright[way < 0 ? 1 : 2], upright[way < 0 ? 4 : 5]]) expect(face[0].map(Math.abs).sort()).toEqual(near([inner, outer]));
      expect(rest[way < 0 ? 1 : 2].slice(0, 2)).toEqual([near([-outer, outer]), near([under, over])]);
      // Towards the slats an upright one is as deep as the gap behind them, and shuts it.
      for (const i of [way < 0 ? 2 : 1, way < 0 ? 5 : 4]) expect(Math.max(...upright[i][0].map(Math.abs))).toBeCloseTo(x / 2 + SLAT.deep, 9);
      // Beside the wall all three have an outer side, and close what stands before it: the plaster ends behind them.
      const [left, right, top] = rest.slice(3);
      expect([left[0], right[0], top[1]]).toEqual([near([-outer, -outer]), near([outer, outer]), near([over, over])]);
      for (const side of [left, right, top]) expect([Math.min(...side[2]), Math.max(...side[2])]).toEqual(near([Math.min(wall, edge), Math.max(wall, edge)]));
      const plaster = solid.sheets.find((sheet) => sheet.stuff === "wall" && sheet.cut?.kind === "hole" && Math.abs(sheet.o[2] - wall) < 1e-6)!, cut = plaster.cut as Extract<Sheet["cut"], { kind: "hole" }>;
      const at = [cut.from[0], cut.to[0]].map((s) => plaster.o[0] + s * plaster.u[0]).sort((a, b) => a - b), head = plaster.o[1] + cut.to[1] * plaster.v[1];
      for (const [end, limit] of [[-at[0], outer], [at[1], outer], [head, over]]) expect(limit - end).toBeCloseTo(JAMB.over, 9);
    }
    // The skirting stands out less than they do.
    expect(SKIRT.thick).toBeLessThan(JAMB.proud);
    expect(solid.sheets.filter(({ stuff, ...sheet }) => stuff === "wall" && spans(sheet)[2][1] < south - 0.001 && spans(sheet)[2][0] > north + 0.001)).toEqual([]);
  });

  it("have a plaster ceiling between them, which ends before a slot they run on up into, and behind the boards across the mouths", () => {
    const { plan, solid } = roomWith("slats"), { x, h, south, north } = plan.passage!;
    const [lid, ...slot] = solid.sheets.filter(({ stuff, o }) => stuff === "ceiling" && o[2] < south && o[2] > north).map(spans);
    expect(lid[1]).toEqual([expect.closeTo(h + JAMB.lid, 9), expect.closeTo(h + JAMB.lid, 9)]);
    expect(lid[0]).toEqual([expect.closeTo(-x / 2 + SLOT.wide, 9), expect.closeTo(x / 2 - SLOT.wide, 9)]);
    // The cloth behind the slats goes on from the floor to the slot's lid, and they themselves nearly.
    const slat = spans(solid.sheets.filter(({ stuff }) => stuff === "slat")[PARTS]), cloth = solid.sheets.filter(({ stuff }) => stuff === "felt").map(spans);
    expect(slat[1]).toEqual([expect.closeTo(SLAT.clear, 9), expect.closeTo(h + SLOT.top, 9)]);
    expect(cloth.map(([, y]) => y)).toEqual([[0, h + SLOT.high], [0, h + SLOT.high]]);
    expect(SLOT.top).toBeLessThan(SLOT.high);
    // The slot is painted as the ceiling is, and shut on all sides but the slats' and below: no light of the lamp in it gets over the ceiling, or into the wall.
    expect(slot).toHaveLength(8);
    for (const [[left, right], [from, to]] of slot) {
      expect([from >= h + JAMB.lid - 1e-9, to <= h + SLOT.high + 1e-9]).toEqual([true, true]);
      expect(Math.min(Math.abs(left), Math.abs(right))).toBeCloseTo(x / 2 - SLOT.wide - SLOT.lip, 9);
    }
    expect(solid.sheets.filter(({ stuff, o }) => stuff === "steel" && o[2] < south && o[2] > north)).toEqual([]);
    // Over the boards' undersides, and under where they end: their inner edge is seen against it.
    expect(JAMB.lid).toBeLessThan(JAMB.wide - JAMB.out);
    // A smoke detector hangs from it, and no light is taken from under that.
    const drum = solid.sheets.filter(({ stuff, o }) => stuff === "plate" && o[2] < south && o[2] > north).map(spans);
    expect(drum.length).toBeGreaterThan(30);
    expect(Math.max(...drum.map(([, y]) => y[1]))).toBeCloseTo(h + JAMB.lid, 9);
    expect(solid.touches.filter(({ o, u, v }) => Math.abs(o[1] - h - JAMB.lid) < 1e-9 && u[1] === 0 && v[1] === 0 && o[2] < south && o[2] > north && Math.abs(u[0]) < 0.2)).toHaveLength(1);
    expect(roomWith("black").solid.sheets.filter(({ stuff, o }) => stuff === "plate" && o[2] < south && o[2] > north)).toEqual([]);
  });

  it("are washed by a strip over them on each side, which nobody sees, and whose light falls on them and not on the floor", () => {
    const { plan, solid } = roomWith("slats"), { x, h, south, north } = plan.passage!, edge = x / 2 - SLOT.wide, lid = h + JAMB.lid;
    const own = solid.strips.filter(({ at }) => at[2] < south && at[2] > north);
    expect(own.map(({ at, group }) => [Math.sign(at[0]), group])).toEqual([[-1, "halo"], [1, "halo"]]);
    expect(solid.sheets.filter(({ stuff, o }) => stuff === "strip" && o[2] < south && o[2] > north)).toEqual([]);
    for (const { at, half, wide, way, spread } of own) {
      const side = Math.sign(at[0]), off = side * at[0], up = at[1], front = off + (wide / 2) * -way[1], low = up - (wide / 2) * Math.abs(way[0]);
      // It hangs in the slot, clear of its rail, and ends before the jambs do.
      expect([off - wide / 2 > edge - SLOT.lip, front < x / 2, up < h + SLOT.high, Math.abs(half[2]) < (south - north) / 2 - 0.1]).toEqual([true, true, true, true]);
      // Whoever stands a hand's breadth or more off the slats, or in a room before the mouths, has the ceiling's edge between their eyes and all of it; and so has whoever sees it in the floor.
      for (const far of [0.15, 0.3, 0.6, 1, 2, 4]) for (const eye of [0.9, 1.2, 1.6, 1.95, -1.6]) {
        const from = x / 2 - far, there = from + ((lid - eye) / (low - eye)) * (front - from);
        if (far > 0.3 || eye > 0) expect(there, `${far} off, ${eye} up`).toBeLessThan(edge);
      }
      // Its beam leans to the wood, and past the ceiling's edge it meets that, and the floor within a finger's breadth of it at most: or there was a bright line along the slats' foot.
      expect(side * way[0]).toBeGreaterThan(0.1);
      expect(x / 2 - (edge + ((edge - front) / (low - lid)) * lid)).toBeLessThan(0.02);
      expect(spread / 2).toBeLessThan(0.5);
    }
    expect(roomWith("black").solid.strips.filter(({ at }) => at[2] < south && at[2] > north).map(({ group }) => group)).toEqual(["strips", "strips", "strips", "strips"]);
  });

  it("are told to the shader by what they have in common, which the jambs do not share", () => {
    const { plan, solid } = roomWith("slats"), far = farSlats(litRoom(solid))!;
    const { x, h, south, north } = plan.passage!;
    expect([far.half, far.high]).toEqual([expect.closeTo(x / 2, 9), expect.closeTo(h, 9)]);
    // The first one's place, counted from both ends.
    expect(far.first - north).toBeCloseTo(south - (far.first + (far.count - 1) * (SLAT.wide + SLAT.gap)), 6);
    expect((far.count + 2) * PARTS).toBe(litRoom(solid).pieces.filter(({ stuff }) => stuff === "slat").length);
  });

  it("get dark between two of them as a slot does, and from afar are told by what one sees of their flanks past the next one", () => {
    // How much of the passage a place so far down a flank looks out to, beside one at its front: what a long slot lets in.
    const open = (down: number) => 1 - down / Math.hypot(down, SLAT.gap), end = open(SLAT.deep);
    const bend = /float down = .+\n\s+if \(.+?s\.tone \*= 1\.0 - ([\d.]+) \* clamp\(down \* \(1\.0 - down\), 0\.0, 0\.25\)/.exec(PHOTO_FRAGMENT)!;
    // The sheet of light has a sample at each end of it, and goes straight from one to the other.
    const straight = (t: number) => 1 + (end - 1) * t;
    for (const t of [0, 0.25, 0.5, 0.75, 1]) expect(Math.abs(straight(t) * (1 - Number(bend[1]) * t * (1 - t)) - open(t * SLAT.deep))).toBeLessThan(0.03);
    // So many times as far along the passage as across it goes the look when several slats meet in a dot.
    for (const slant of [2, 3, 4, 6]) {
      const seen = Math.min(SLAT.deep, SLAT.gap / slant), whole = 1 - (Math.hypot(seen, SLAT.gap) - SLAT.gap) / seen;
      expect(Math.abs(straight(0.2) - whole), `slant ${slant}`).toBeLessThan(0.11);
    }
  });

  it("have a line for every year their tree grew, seen by whoever stands before them and gone from further off, and are no lighter or darker for it", () => {
    const [, least, more] = /float each = ([\d.]+) \+ ([\d.]+) \* luck/.exec(PHOTO_FRAGMENT)!.map(Number), [, year, mean] = /\(1\.0 - much \* \((smoothstep\(.+?year\)) - ([\d.]+)\)\)/.exec(PHOTO_FRAGMENT)!;
    const [, gone, whole] = /\* smoothstep\(([\d.]+), ([\d.]+), wide \/ each\)/.exec(PHOTO_FRAGMENT)!.map(Number);
    const smoothstep = (a: number, b: number, v: number) => ((t) => t * t * (3 - 2 * t))(Math.min(1, Math.max(0, (v - a) / (b - a)))), line = new Function("smoothstep", "year", `return ${year};`).bind(null, smoothstep) as (year: number) => number;
    const at = Array.from({ length: 1000 }, (_, i) => line((i + 0.5) / 1000));
    expect(at.reduce((sum, v) => sum + v, 0) / at.length).toBeCloseTo(Number(mean), 2);
    // It darkens through the summer, and the next spring begins all at once: but nowhere is there a step a dot could not follow.
    expect([Math.max(...at), at[0], at[999]]).toEqual([expect.closeTo(1, 2), 0, expect.closeTo(0, 2)]);
    // A dot is a millimetre broad from as far off as the passage lets one stand, and two from the rooms.
    expect(0.001 / (least + more)).toBeLessThan(whole);
    expect(0.0035 / (least + more)).toBeGreaterThan(gone);
  });

  it("have flanks whose light goes on over half their height without the step it was traced with, and keeps what their fronts have there too", () => {
    // The shader's own words, with one number for a colour.
    const words = /vec3 evened\([^)]*\) \{([\s\S]+?)\n\}/.exec(FLANK_FRAGMENT)![1].replace("vec3 off", "let off").replace(/vec3\(/, "(");
    const smoothstep = (a: number, b: number, v: number) => ((t) => t * t * (3 - 2 * t))(Math.min(1, Math.max(0, (v - a) / (b - a)))), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
    const evened = new Function("clamp", "pow", "smoothstep", "under", "over", "frontUnder", "frontOver", "up", words).bind(null, clamp, Math.pow, smoothstep) as (...given: number[]) => number;
    for (const [falls, step] of [[0, 0.25], [0, 4], [1.5, 2.5], [-0.8, 0.8], [2, 1]]) {
      // A front's light that rises evenly, and a flank's that has a third of it and the step, which the smoothing drew out over a few samples.
      const front = (up: number) => 0.1 * Math.exp(falls * up), flank = (up: number) => (front(up) / 3) * step ** smoothstep(HALVES.from, HALVES.to, up);
      const mended = Array.from({ length: 201 }, (_, i) => i / 200).map((up) => flank(up) * evened(flank(HALVES.under), flank(HALVES.over), front(HALVES.under), front(HALVES.over), up));
      mended.forEach((v, i) => expect(v / front(i / 200)).toBeCloseTo((step ** 0.5) / 3, 2));
    }
  });

  it("have flanks that are read on the sheet of light where they lie, each beside its own front, and no jamb among them", () => {
    const lit = litRoom(roomWith("slats").solid), side = lit.size, oak = lit.pieces.filter(({ stuff }) => stuff === "slat"), { position, own, front, up } = flanksOf(lit.pieces, side), count = slatsAmong(oak);
    expect(up).toHaveLength((count - 2) * 4 * 6);
    // Where in the room a place on a piece's samples is.
    const placeOn = ({ o, u, v, rect }: (typeof oak)[number], x: number, y: number) => [0, 1, 2].map((c) => o[c] + (u[c] * (x * side - rect![0] - 0.5)) / (rect![2] - 1) + (v[c] * (y * side - rect![1] - 0.5)) / (rect![3] - 1)) as Triple;
    const flanks = oak.slice(PARTS, (count - 1) * PARTS).flatMap((piece, i) => (i % 3 ? [{ piece, face: oak[PARTS + i - (i % 3)] }] : []));
    flanks.forEach(({ piece, face }, i) => {
      expect(Math.abs(piece.u[2]) + Math.abs(piece.v[2])).toBeLessThan(1e-9);
      for (let corner = 6 * i; corner < 6 * i + 6; corner += 5) {
        const [x, y] = [0, 1].map((c) => (position[3 * corner + c] + 1) / 2), here = placeOn(piece, x, y);
        expect(here[1]).toBeCloseTo(SLAT.clear + up[corner] * (face.u[1] + face.v[1] < 0 ? -1 : 1) * (face.u[1] + face.v[1]), 3);
        [HALVES.under, HALVES.over].forEach((share, k) => {
          const [mine, its] = [placeOn(piece, own[4 * corner + 2 * k], own[4 * corner + 2 * k + 1]), placeOn(face, front[4 * corner + 2 * k], front[4 * corner + 2 * k + 1])];
          const high = SLAT.clear + share * Math.abs(face.u[1] + face.v[1]);
          expect([mine[1], its[1]]).toEqual([expect.closeTo(high, 3), expect.closeTo(high, 3)]);
          // The same column of the flank, and the middle of the front.
          expect(mine[0]).toBeCloseTo(here[0], 4);
          expect(its[2]).toBeCloseTo(face.o[2] + (face.u[2] + face.v[2]) / 2, 3);
        });
      }
    });
  });

  it("have knots no larger than a pea on their faces, and between them screws that a gap has room for", () => {
    const [, off] = /across - ([\d.]+) \* \(knot\.z - 0\.5\)/.exec(PHOTO_FRAGMENT)!.map(Number), [, least, more] = /pea = ([\d.]+) \+ ([\d.]+) \* knot\.w \* knot\.w/.exec(PHOTO_FRAGMENT)!.map(Number);
    expect(least + more).toBeLessThan(0.004);
    expect(off / 2 + least + more).toBeLessThan(SLAT.wide / 2 - 0.002);
    const [, head] = /smoothstep\(0\.5, -0\.5, \(head - ([\d.]+)\) \/ wide\)/.exec(PHOTO_FRAGMENT)!.map(Number);
    expect(2 * head).toBeLessThan(SLAT.gap - 0.004);
  });

  it("have jambs that throw a soft shade on the plaster beside them, which parts from them in a dark groove and is gone without an edge a hand's breadth further", () => {
    const wall = PHOTO_FRAGMENT.slice(PHOTO_FRAGMENT.indexOf("void beaded(")), [, reach] = /if \(off > ([\d.]+)/.exec(wall)!;
    const [, words, dark, paler, , wide, least, more] = /s\.tone \*= (\(.+?\)\)) \* \(1\.0 - \(([\d.]+) - ([\d.]+) \* min\(off, ([\d.]+)\)\) \* line\(off, ([\d.]+) \* \(([\d.]+) \+ ([\d.]+) \*/.exec(wall)!;
    const shade = new Function("off", "sqrt", `return ${words};`), at = (off: number) => shade(off, Math.sqrt) as number;
    expect(at(0)).toBeLessThan(0.65);
    expect(at(Number(reach))).toBeGreaterThan(0.99);
    for (let off = 0; off < 0.1; off += 0.005) expect(at(off + 0.005)).toBeGreaterThan(at(off));
    // As broad as the bead of a shadow gap leaves it, a millimetre more or less: from the first room's far corner the board hides seven millimetres of the wall behind it, and some of the groove is still seen.
    const [narrow, broad] = [Number(wide) * Number(least), Number(wide) * (Number(least) + Number(more))];
    expect([narrow, broad]).toEqual([expect.closeTo(0.0085, 4), expect.closeTo(0.0115, 4)]);
    expect(narrow).toBeGreaterThan(JAMB.proud * 0.47);
    // Black behind the board, and never lighter at the bead than a shade.
    expect(Number(dark)).toBeGreaterThan(0.9);
    expect(Number(dark) - Number(paler) * Number(wide)).toBeGreaterThan(0.55);
  });

  it("leave a room without them as it is", () => {
    const { sheets } = roomWith("black").solid;
    expect(asHung(sheets)).toBe(sheets);
  });

  it("are the same for whoever comes, whenever: these numbers must never change by themselves", () => {
    expect(ownSlats(COUNT, MORE)).toEqual(sides);
    expect(sides.map((slats) => [slats[0], slats[23], slats[55]].map(({ luck }) => Number(luck.toFixed(5))))).toMatchInlineSnapshot(`
      [
        [
          0.544,
          0.07106,
          0.52433,
        ],
        [
          0.45061,
          0.22596,
          0.5294,
        ],
        [
          0.50443,
          0.63306,
          0.56583,
        ],
      ]
    `);
  });
});
