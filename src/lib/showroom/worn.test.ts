import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { arrival } from "./arrival";
import { FRAMES, lensFor, outerSize, planHanging, wallsOf } from "./hanging";
import type { HangingPlan, Wall } from "./hanging";
import { looseOf, MARK_KINDS, marksOf, seenStretch } from "./marks";
import { PLAQUE, plaquePlace } from "./options";
import { PHOTO_FRAGMENT, WORN_FRAGMENT } from "./photo-shaders";
import { CARD, LEAF, leafOf, LEDGE, SKIRT } from "./solid";
import { ACROSS, allAlong, BEFORE, CLEAR, HOLD, HOOKS, LENGTH, PULLED, tracePieces, TRACES, tracesOf } from "./worn";
import type { Trace } from "./worn";

/** What the walls have been through (D1080). Judges took these for a photograph's as long as they were faint, few, no two alike in a picture, and beside whatever had left them there. */

const SIZES: readonly [number, number][] = [[0.5, 0.75], [0.4, 0.6], [1.2, 0.8], [0.9, 0.9], [0.3, 0.4]];
const planOf = (count: number, rooms: 1 | 2) => planHanging(Array.from({ length: count }, (_, i) => outerSize(SIZES[i % 5][0], SIZES[i % 5][1], FRAMES.black)), { rooms });
/** So far a trace reaches along its wall and up it. */
const reach = ({ half: [a, b], up }: Trace) => (up ? [b, a] : [a, b]);
const same = (a: Wall, b: Wall) => a.name === b.name && Math.abs(a.ox - b.ox) < 1e-6 && Math.abs(a.oz - b.oz) < 1e-6;
const alongOf = (wall: Wall, x: number, z: number) => (x - wall.ox) * wall.dx + (z - wall.oz) * wall.dz;
const inRoom = (traces: readonly Trace[], room: Parameters<typeof wallsOf>[0]) => traces.filter(({ wall }) => wallsOf(room).some((one) => same(one, wall)));
/** What hangs on a wall: where along it and how high its middle is, and its size. */
const hungOn = (plan: HangingPlan, wall: Wall) => plan.placements.filter((one) => one.nx === wall.nx && one.nz === wall.nz && Math.abs((one.x - wall.ox) * wall.nx + (one.z - wall.oz) * wall.nz) < 0.1).map((p) => ({ ...p, s: alongOf(wall, p.x, p.z) }));
/** What of a trace shows, along its wall: a middle and half a length for each part. A joint shows no further than so far to each side, narrower than the piece it is drawn on; of two holes there is wall between them; and a work may hide a part of what was painted over beside it. */
function shownOf(plan: HangingPlan, trace: Trace): [at: number, wide: number][] {
  const { kind, s, y, half } = trace, [a, b] = reach(trace);
  if (kind === "joint") return [[s, 0.05]];
  if (kind === "filled") return [-1, 1].map((side) => [s + side * (half[0] - half[1]), half[1]]);
  const over = kind === "touched" ? hungOn(plan, trace.wall).find((p) => Math.abs(p.s - s) < p.w / 2 + a + CLEAR.work && Math.abs(p.y - y) < p.h / 2 + b) : undefined;
  if (!over) return [[s, a]];
  const side = Math.sign(s - over.s), [from, to] = [over.s + side * (over.w / 2 + CLEAR.work), s + side * a];
  return [[(from + to) / 2, Math.abs(to - from) / 2]];
}
/** The way through or the door in a wall, where it has one: its two sides. */
function wayIn(plan: HangingPlan, leaf: ReturnType<typeof leafOf>, wall: Wall): [number, number] | null {
  const { passage } = plan;
  if (passage && wall.dz === 0 && [passage.south, passage.north].some((z) => Math.abs(z - wall.oz) < 1e-6)) return [(wall.length - passage.x) / 2, (wall.length + passage.x) / 2];
  return leaf && same(leaf.wall, wall) ? [leaf.at - LEAF.wide / 2 - LEAF.frame, leaf.at + LEAF.wide / 2 + LEAF.frame] : null;
}
const OWN = [[3, 250], [17, 91], [200, 0], [119, 124], [217, 213]] as const;

describe("what the walls have been through", () => {
  it.each([[4, 1, "beside"], [10, 1, "below"], [14, 2, "beside"], [30, 2, "below"]] as const)("is where it can be: with %i works in %i rooms, their plaques %s them", (count, rooms, plaques) => {
    const plan = planOf(count, rooms), leaf = leafOf(plan, plaques), { passage } = plan;
    for (const own of OWN) {
      for (const trace of tracesOf(plan, plaques, own)) {
        const { wall, kind, y, lot, half } = trace, [, b] = reach(trace);
        const ledge = plan.rooms.find((room) => wallsOf(room).some((one) => same(one, wall)))!.h - LEDGE.under - LEDGE.thick;
        expect(y - b).toBeGreaterThan(SKIRT.high - 1e-9);
        expect(y + b).toBeLessThan(ledge + 1e-9);
        expect(lot > 0 && lot < 1).toBe(true);
        for (const [at, wide] of shownOf(plan, trace)) {
          expect(at - wide).toBeGreaterThan(CLEAR.corner);
          expect(at + wide).toBeLessThan(wall.length - CLEAR.corner);
          const clear = (x: number, high: number, w: number, h: number, far = 0) => Math.abs(x - at) > wide + w / 2 + far - 1e-9 || Math.abs(high - y) > b + h / 2 + far - 1e-9;
          // A joint goes on behind the works.
          for (const p of kind === "joint" ? [] : hungOn(plan, wall)) {
            const label = plaquePlace(plaques, p.w, p.h, p.y, CARD.high, p.rows);
            expect(clear(p.s, p.y, p.w, p.h, CLEAR.work)).toBe(true);
            expect(clear(p.s + label.x, p.y + label.y, PLAQUE.wide, CARD.high, CLEAR.work)).toBe(true);
          }
          const far = kind === "hands" ? HOLD[0] - half[1] - 0.01 : kind === "filled" ? CLEAR.before : kind === "rubbed" ? CLEAR.carried - 0.01 : CLEAR.door;
          if (leaf && same(leaf.wall, wall)) expect(clear(leaf.at, LEAF.high / 2, LEAF.wide, LEAF.high, far)).toBe(true);
          if (passage && wall.dz === 0 && [passage.south, passage.north].some((z) => Math.abs(z - wall.oz) < 1e-6)) expect(clear(wall.length / 2, passage.h / 2, passage.x, passage.h, far)).toBe(true);
        }
      }
    }
  });

  it("is beside whatever left it there: a work, or a way in", () => {
    const found = new Set<string>();
    for (const [count, rooms] of [[4, 1], [10, 1], [14, 2], [30, 2]] as const) {
      const plan = planOf(count, rooms), leaf = leafOf(plan, "beside");
      for (let own = 0; own < 40; own += 1) {
        for (const trace of tracesOf(plan, "beside", [own, 91]).filter(({ kind }) => kind === "filled" || kind === "touched" || kind === "rubbed")) {
          const { wall, kind, s, y } = trace, [a, b] = reach(trace), way = wayIn(plan, leaf, wall);
          const beside = hungOn(plan, wall).some((p) => {
            const [left, right, under, over] = [p.s - p.w / 2, p.s + p.w / 2, p.y - p.h / 2, p.y + p.h / 2];
            // Under one of its lower corners; over it, or at both its sides; and so near to one of its sides that it hides a part, or all but does.
            if (kind === "rubbed") return under - y - b > 0 && under - y - b < 0.12 && Math.min(Math.abs(s - left), Math.abs(s - right)) < 0.13;
            if (kind === "filled") return Math.abs(s - p.s) < 0.04 && (y - over > 0 ? y - over < 0.4 : s - a < left && s + a > right);
            return Math.min(Math.abs(s - left), Math.abs(s - right)) < 0.6 * a + 0.01 && y > under && y < over;
          });
          // No higher than a trolley is, and within a step of where that came in.
          const carried = kind === "rubbed" && way !== null && y < 1 && Math.min(...way.map((edge) => Math.abs(s - edge))) < 1;
          expect([kind, beside || carried]).toEqual([kind, true]);
          found.add(carried ? "beside a way in" : kind);
        }
      }
    }
    expect(found).toEqual(new Set(["filled", "touched", "rubbed", "beside a way in"]));
  });

  it("is never two of a kind in one picture: another like it is across the room, corner to corner, and none is on the far wall seen through the passage", () => {
    for (const [count, rooms] of [[4, 1], [10, 1], [14, 2], [30, 2]] as const) {
      const plan = planOf(count, rooms);
      for (let own = 0; own < 40; own += 1) {
        const traces = tracesOf(plan, "beside", [own, 91]);
        for (const room of plan.rooms) {
          const here = inRoom(traces, room), spot = ({ wall, s }: Trace) => [wall.ox + s * wall.dx, wall.oz + s * wall.dz];
          expect(here.length).toBeGreaterThanOrEqual(4);
          // About one for three metres of wall, and hands by the way in.
          expect(here.length).toBeLessThan((2 * (room.x + room.z)) / 2.2);
          here.forEach((one, k) => {
            for (const other of here.slice(k + 1).filter(({ kind }) => kind === one.kind)) {
              const [[x, z], [u, v]] = [spot(one), spot(other)];
              expect(Math.abs(x - u) >= ACROSS * room.x && Math.abs(z - v) >= ACROSS * room.z).toBe(true);
            }
          });
        }
        if (!plan.passage) continue;
        const [through, far] = plan.rooms.map((room) => new Set(inRoom(traces, room).filter(({ wall }) => wall.nz > 0.5).map(({ kind }) => kind)));
        for (const kind of far) expect(through.has(kind)).toBe(false);
      }
    }
  });

  it("is seen by whoever comes in: two of them or more on a wide screen, and mostly one or more on an upright one", () => {
    let [upright, all] = [0, 0];
    for (const [count, rooms] of [[2, 2], [4, 1], [9, 1], [14, 2], [24, 2]] as const) {
      const plan = planOf(count, rooms);
      for (const [width, height] of [[1440, 810], [390, 844]] as const) {
        const half = Math.tan((lensFor(width, height) * Math.PI) / 360), look = arrival(plan, { width, height, focal: height / 2 / half });
        for (const own of OWN) {
          const seen = inRoom(tracesOf(plan, "beside", own), plan.rooms[0]).filter(({ wall, s, y, kind }) => {
            const [dx, dz] = [wall.ox + s * wall.dx - look.x, wall.oz + s * wall.dz - look.z];
            const [far, right] = [-Math.sin(look.yaw) * dx - Math.cos(look.yaw) * dz, Math.cos(look.yaw) * dx - Math.sin(look.yaw) * dz];
            return far > 0.4 && Math.abs(right / far) < (half * width) / height && Math.abs(((kind === "joint" ? 2.3 : y) - 1.6) / far) < half;
          });
          if (width > height) expect(seen.length).toBeGreaterThanOrEqual(2);
          else [upright, all] = [upright + Math.min(1, seen.length), all + 1];
        }
      }
    }
    expect(upright / all).toBeGreaterThan(0.7);
  });

  it("has joints from the skirting to the ledge, and holes as far apart as a wire's two hooks", () => {
    for (let own = 0; own < 40; own += 1) {
      const plan = planOf(6, 2), traces = tracesOf(plan, "beside", [own, 13]);
      for (const { y, half } of traces.filter(({ kind }) => kind === "joint")) {
        expect(y - half[0]).toBeCloseTo(SKIRT.high, 9);
        expect(plan.rooms.some((room) => Math.abs(y + half[0] - (room.h - LEDGE.under - LEDGE.thick)) < 1e-9)).toBe(true);
      }
      for (const { half: [a, b] } of traces.filter(({ kind }) => kind === "filled")) {
        expect(2 * (a - b)).toBeGreaterThanOrEqual(HOOKS[0] - 1e-9);
        expect(2 * (a - b)).toBeLessThanOrEqual(HOOKS[1] + 0.1);
      }
    }
  });

  it("has hands once in a room, beside its opening, or at the side its door opens at", () => {
    for (const [count, rooms] of [[6, 1], [14, 2]] as const) {
      const plan = planOf(count, rooms), leaf = leafOf(plan, "beside")!;
      for (const own of OWN) {
        const traces = tracesOf(plan, "beside", own);
        for (const room of plan.rooms) {
          const hands = inRoom(traces, room).filter(({ kind }) => kind === "hands");
          expect(hands.length).toBe(1);
          const [{ wall, s, y }] = hands, edge = plan.passage ? Math.abs(s - wall.length / 2) - plan.passage.x / 2 : -leaf.hinge * (s - leaf.at) - LEAF.wide / 2 - LEAF.frame;
          expect(edge).toBeGreaterThanOrEqual(HOLD[0] - 1e-9);
          expect(edge).toBeLessThanOrEqual(HOLD[1] + 1e-9);
          expect(y > 1.2 && y < 1.45).toBe(true);
        }
      }
    }
  });

  it("stays the same in one showroom and differs from one to the next, and between its two rooms", () => {
    const plan = planOf(14, 2), traces = tracesOf(plan, "beside", [17, 91]);
    expect(tracesOf(plan, "beside", [17, 91])).toEqual(traces);
    expect(tracesOf(plan, "beside", [18, 91])).not.toEqual(traces);
    const [first, second] = plan.rooms.map((room) => inRoom(traces, room).map(({ wall, kind, s }) => `${wall.name} ${kind} ${s.toFixed(2)}`));
    expect(first).not.toEqual(second);
    expect(new Set(Array.from({ length: 30 }, (_, own) => tracesOf(plan, "beside", [own, 5])).flat().map(({ kind }) => kind))).toEqual(new Set(TRACES.slice(0, TRACES.indexOf("length"))));
  });

  it("keeps off what is screwed to the walls and what runs up them", () => {
    const plan = planOf(6, 1);
    for (let own = 0; own < 40; own += 1) {
      const bare = tracesOf(plan, "beside", [own, 7]).find(({ kind }) => kind !== "hands")!, { wall } = bare;
      const off = (trace: Trace, at: number, far: number) => shownOf(plan, trace).every(([s, wide]) => Math.abs(s - at) > wide + far - 1e-9);
      for (const trace of tracesOf(plan, "beside", [own, 7], [[wall.ox + bare.s * wall.dx, bare.y, wall.oz + bare.s * wall.dz]])) {
        if (!same(trace.wall, wall) || trace.kind === "hands") continue;
        expect(off(trace, bare.s, CLEAR.fixed) || Math.abs(trace.y - bare.y) > reach(trace)[1] + CLEAR.fixed - 1e-9).toBe(true);
      }
      const loose = looseOf(plan, "beside", [own, 7]), [run] = loose;
      for (const trace of tracesOf(plan, "beside", [own, 7], [], loose)) {
        if (!run || !same(run.wall, trace.wall) || trace.kind === "hands") continue;
        expect(off(trace, run.s, CLEAR.fixed) || trace.y + reach(trace)[1] < run.y - CLEAR.fixed + 1e-9).toBe(true);
      }
    }
  });

  it("leaves what is mended alone, but for a joint, which may be what was mended there", () => {
    const plan = planOf(14, 2);
    for (let own = 0; own < 30; own += 1) {
      const marks = marksOf(plan, "beside", [own, 29]), traces = tracesOf(plan, "beside", [own, 29], [], [], marks);
      // They are about as many as without: a wall has room for both.
      expect(traces.length).toBeGreaterThan(0.8 * tracesOf(plan, "beside", [own, 29]).length);
      for (const trace of traces.filter((one) => one.kind !== "joint")) {
        for (const mark of marks.filter((one) => same(one.wall, trace.wall))) {
          const [wide, high] = MARK_KINDS[mark.kind].half;
          for (const [at, reached] of shownOf(plan, trace)) expect(Math.abs(mark.s - at) > wide + reached + CLEAR.mended - 1e-9 || Math.abs(mark.y - trace.y) > high + reach(trace)[1] + CLEAR.mended - 1e-9).toBe(true);
        }
      }
    }
  });

  it("has the roller's lanes up every wall and dust on every skirting, but for where one walks through, and the skirting's lengths begin at one of its ends", () => {
    for (const [count, rooms] of [[6, 1], [14, 2]] as const) {
      const plan = planOf(count, rooms), leaf = leafOf(plan, "beside")!, own = [17, 91] as const, foot = allAlong(plan, "beside", own);
      expect(allAlong(plan, "beside", own)).toEqual(foot);
      expect(allAlong(plan, "beside", [18, 91])).not.toEqual(foot);
      for (const room of plan.rooms) {
        for (const wall of wallsOf(room)) {
          const here = foot.filter((one) => same(one.wall, wall)), dust = here.filter(({ kind }) => kind === "dust").sort((a, b) => a.s - b.s), [from, to] = seenStretch(plan, room, wall, "beside");
          const gap = wayIn(plan, leaf, wall);
          const runs = (gap ? [[from, gap[0]], [gap[1], to]] : [[from, to]]).filter(([a, b]) => b - a > 0.3);
          expect(dust.map(({ s, half }) => [s - half[0], s + half[0]].map((x) => +x.toFixed(6)))).toEqual(runs.map(([a, b]) => [a + SKIRT.thick, b - SKIRT.thick].map((x) => +x.toFixed(6))));
          // The lanes go up all of the same runs, from the skirting to the ledge, and over the way in there are none.
          const lanes = here.filter(({ kind }) => kind === "lanes").sort((a, b) => a.s - b.s);
          expect(lanes.map(({ s, half }) => [s - half[1], s + half[1]].map((x) => +x.toFixed(6)))).toEqual(runs.map((run) => run.map((x) => +x.toFixed(6))));
          for (const { y, half } of lanes) expect([y - half[0], y + half[0]].map((x) => +x.toFixed(6))).toEqual([SKIRT.high, room.h - LEDGE.under - LEDGE.thick].map((x) => +x.toFixed(6)));
          for (const { s, half } of here.filter(({ kind }) => kind === "length")) {
            const [a, b] = runs.find(([left, right]) => s > left && s < right)!;
            expect([s - a, b - s].some((far) => Math.abs(far / LENGTH - Math.round(far / LENGTH)) < 1e-6)).toBe(true);
            expect(s - half[0] >= a - 1e-9 && s + half[0] <= b + 1e-9).toBe(true);
          }
        }
      }
      const low = foot.filter(({ kind }) => kind !== "lanes"), { position, index } = tracePieces(low);
      low.forEach(({ wall, kind }, i) => {
        const corners = [0, 1, 2, 3].map((k) => Array.from(position.slice((i * 4 + k) * 3, (i * 4 + k) * 3 + 3)));
        const before = corners.map(([x, , z]) => (x - wall.ox) * wall.nx + (z - wall.oz) * wall.nz), high = corners.map(([, y]) => y);
        const [u, v] = [1, 2].map((k) => corners[index[i * 6 + k] - i * 4].map((value, n) => value - corners[index[i * 6] - i * 4][n]));
        if (kind === "dust") {
          // It lies on the skirting, from its edge to the wall, and is seen from above.
          expect(Math.min(...before)).toBeCloseTo(0, 5);
          expect(Math.max(...before)).toBeCloseTo(SKIRT.thick, 5);
          high.forEach((y) => expect(y - SKIRT.high > 0.0004 && y - SKIRT.high < 0.0015).toBe(true));
          expect(u[2] * v[0] - u[0] * v[2]).toBeGreaterThan(0);
        } else {
          before.forEach((far) => expect(far - SKIRT.thick > 0.0004 && far - SKIRT.thick < 0.0015).toBe(true));
          expect(Math.min(...high)).toBeCloseTo(0, 5);
          expect(Math.max(...high)).toBeCloseTo(SKIRT.high, 5);
          expect((u[1] * v[2] - u[2] * v[1]) * wall.nx + (u[0] * v[1] - u[1] * v[0]) * wall.nz).toBeGreaterThan(0);
        }
      });
    }
  });

  it("is drawn right before its wall, faces the room, and is told what it is and where light comes from", () => {
    const plan = planOf(14, 2), traces = tracesOf(plan, "beside", [17, 91]), { position, on, what, index } = tracePieces(traces);
    expect([position.length, on.length, what.length, index.length]).toEqual([12, 12, 16, 6].map((n) => n * traces.length));
    traces.forEach((trace, i) => {
      const { wall, kind, s, y, half, lot } = trace, [a, b] = reach(trace);
      const corner = (k: number) => Array.from(position.slice((i * 4 + k) * 3, (i * 4 + k) * 3 + 3));
      for (let k = 0; k < 4; k += 1) {
        const [x, high, z] = corner(k), before = (x - wall.ox) * wall.nx + (z - wall.oz) * wall.nz;
        expect(before).toBeGreaterThan(0.0004);
        expect(before).toBeLessThan(0.0015);
        expect(Math.abs(alongOf(wall, x, z) - s)).toBeCloseTo(a, 4);
        expect(Math.abs(high - y)).toBeCloseTo(b, 4);
        const told = Array.from(what.slice((i * 4 + k) * 4, (i * 4 + k) * 4 + 4));
        expect(told[0]).toBe(TRACES.indexOf(kind));
        [lot, ...half].forEach((value, n) => expect(told[n + 1]).toBeCloseTo(value, 5));
        const [along, across, right] = Array.from(on.slice((i * 4 + k) * 3, (i * 4 + k) * 3 + 3));
        // Its length runs up the wall, or to the right as whoever faces the wall sees it; and from the wall's left half the room's middle is on the right.
        expect(along).toBeCloseTo(trace.up ? high - y : alongOf(wall, x, z) - s, 4);
        expect(across).toBeCloseTo(trace.up ? alongOf(wall, x, z) - s : high - y, 4);
        expect(Math.sign(right)).toBe(Math.sign(wall.length / 2 - s));
      }
      // Only what faces the eye is drawn: both its triangles turn the side to the room that is seen.
      for (const at of [0, 3]) {
        const [p, q, r] = [0, 1, 2].map((k) => corner(index[i * 6 + at + k] - i * 4));
        const [u, v] = [q, r].map((one) => one.map((value, n) => value - p[n]));
        expect((u[1] * v[2] - u[2] * v[1]) * wall.nx + (u[0] * v[1] - u[1] * v[0]) * wall.nz).toBeGreaterThan(0);
      }
    });
  });

  // It goes over that picture when nothing is left of how far off things are. By a share of the way there, a label across the room was no nearer than its wall, and had the roller's lanes over it.
  it("is seen at rest on the piece it lies on alone, and not on what is before that, be it as thin as a label", () => {
    const most = Number(/return piece >= 0 && abs\(dot\(vPlace - pieceDot\(piece, 0\)\.xyz, n\)\) > ([\d.]+) \* length\(n\);/.exec(WORN_FRAGMENT)![1]);
    expect(most).toBeGreaterThan(1.5 * BEFORE);
    for (const { thick } of [CARD, SKIRT]) expect(most).toBeLessThan(thick - BEFORE);
  });
});

describe("how much of all that there is", () => {
  /** A number a shader reckons, worked out here with every picture, hump and step at a half: what is asked is only what the owner's slider does to it. */
  const half = () => 0.5, all = { r: 0.5, g: 0.5, b: 0.5, a: 0.5 };
  const given = {
    exp: half, smoothstep: half, step: half, max: Math.max, min: Math.min, worn: all, abs: Math.abs, length: half, sin: half, vec2: () => 0, texture: () => all, textureLod: () => all, uPlaster: 0,
    p: { y: 0.1 }, on: { x: 0.1, y: 0.1 }, cloud: { x: 0.1, y: 0.1 }, knock: { x: 0, y: 0 }, rubbed: all, door: 0.1, beside_: 0.1, above: 0.1, side: 1, rim: 0.1, inner: 0.5, near_: 0.5, eased: 0.5, full: 0.5, dirt: 0.5,
  };
  const signs: [string, RegExp][] = [
    ["scuffs on wall, skirting and service door", /float often = ([^;]+);/],
    ["filled holes", /specked\(s, q, side, ([^,;]+), wide\);/],
    ["knocks in an opening's edge", /min\(vec3\(0\.4\), 1\.5 \* s\.tone\), ([^;]+)\);/],
    ["the grey of hands beside it", /hands = ([^;]+);/],
    ["the grey at a wall's foot", /s\.tone \*= 1\.0 - (uYears[^;]+);/],
    ["the grey of hands on the service door", /rubs = ([^;]+);/],
    ["the chips in its frame", /rubOff\(s\.tone\), (0\.6[^;]+)\);/],
    ["dust on the skirting", /1\.5 \* s\.tone \+ 0\.012\), ([^;]+?)\) \* \(1\.0 - 0\.4 \* line/],
    ["the mop's haze over the floor", /1\.3 \* s\.tone\), ([^;]+)\);/],
  ];

  it.each(signs)("is the owner's to say: at nothing there are none of the walls' own marks either, and as it comes all of them (%s)", (_, words) => {
    const told = words.exec(PHOTO_FRAGMENT)![1];
    const much = (uYears: number) => ["leaf", "board", ""].map((where) => {
      const names = { ...given, uYears, leaf: where === "leaf", board: where === "board" };
      return Number(new Function(...Object.keys(names), `return ${told};`)(...Object.values(names)));
    });
    expect(much(0).map(Math.abs)).toEqual([0, 0, 0]);
    much(1).forEach((one, i) => {
      expect(one).toBeGreaterThan(0);
      expect(much(0.5)[i]).toBeCloseTo(one / 2, 9);
    });
  });

  it("leaves nothing low on the service door's leaf where it is nothing", () => {
    expect(PHOTO_FRAGMENT).toContain("rubOff(s.tone), min(uYears * LEFT[i][1].z, 1.0) *");
  });

  it("leaves no scuff where it is nothing, and takes nothing of the light with a trace either", () => {
    expect(PHOTO_FRAGMENT).toContain("float there = smoothstep(0.0, 0.06, often - luck.x);\n  if (there <= 0.0) return vec2(0.0);");
    expect(WORN_FRAGMENT).toContain("outColor = vec4((1.0 + uWorn * much) * (1.0 - uWorn * min(full * gap, 0.8)), 1.0);");
    // One slider for both programs, and for the places that were mended.
    const age = /function age\(much: number\) \{([\s\S]*?)\n {2}\}/.exec(readFileSync("src/lib/showroom/photo.ts", "utf8"))![1];
    expect(age).toContain("worn.material.uniforms.uWorn.value = uniforms.uYears.value = much;");
    expect(age).toContain("lot <= much");
  });

  it("lies under a label however far off and aslant that is seen", () => {
    // A wall gets deeper from one dot to the next by as much as that dot spans across the look, and a trace is pulled so far to the eye: told straight off the wall, at the worst slant, on a walk's small picture.
    const [fov, high, far] = [50, 360, 18], dot = (2 * Math.tan((fov * Math.PI) / 360)) / high;
    // And by one step of the depths the card tells apart: 24 bits of them from a quarter of a metre on.
    const pulled = PULLED * far * dot + far ** 2 / 0.25 / 2 ** 24;
    expect(BEFORE + pulled).toBeLessThan(CARD.thick - 0.0005);
    expect(PULLED).toBeGreaterThan(0);
    expect(readFileSync("src/lib/showroom/photo.ts", "utf8")).toContain("polygonOffsetFactor: -PULLED,");
  });
});
