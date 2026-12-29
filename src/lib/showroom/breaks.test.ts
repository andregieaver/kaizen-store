import { describe, expect, it } from "vitest";

import { aimed } from "./aimed";
import { BEAM, BOXED, CLEAR, clearOf, HATCH, isBeam, LOWEST, PIPES, pipesOf, RUNS, shadeOf, type Block, type Boxed } from "./breaks";
import { STRAIGHT } from "./glsl/straight";
import { f } from "./glsl/words";
import { FRAMES, HUNG_CLOSE, outerSize, planHanging, wallsOf, type HangingOptions, type Pin } from "./hanging";
import { litRoom, type LitRoom, type Piece } from "./light-map";
import { MARK_KINDS, marksOf } from "./marks";
import { RAIL_OFFSET, type PlaqueKey, type Triple } from "./options";
import { PHOTO_FRAGMENT } from "./photo-shaders";
import { breaksOf, cross, dot, LEDGE, roofOf, SKIRT, solidRoom, type Sheet, type SolidChoices, type SolidWork } from "./solid";
import { HUNG_DOTS, hungNumbers, LEAST, RINGS, spotAt } from "./straight";

/** What breaks the plain box of a room (D1080): it is in nobody's way whatever hangs there, it is shut and seen from its right side as the room itself is, and its shade is the one it would throw. */

const SIZES: readonly [number, number][] = [[0.5, 0.75], [0.4, 0.6], [1.2, 0.8], [0.9, 0.9], [0.3, 0.4], [1.6, 1.9]];
interface Look { count: number; rooms: 1 | 2; plaques?: PlaqueKey; glass?: HangingOptions; pins?: (i: number) => Pin | undefined; choices?: Partial<SolidChoices> }
function room({ count, rooms, plaques = "beside", glass = {}, pins, choices = {} }: Look) {
  const hung = Array.from({ length: count }, (_, i): SolidWork => ({ width: SIZES[(i * 5 + count) % 6][0], height: SIZES[(i * 5 + count) % 6][1], bare: false }));
  const plan = planHanging(hung.map(({ width, height }, i) => ({ ...outerSize(width, height, FRAMES.oak), ...(pins?.(i) ? { pin: pins(i) } : {}) })), { rooms, ...glass, ...(pins ? HUNG_CLOSE : {}) });
  const all: SolidChoices = { frames: "oak", passage: rooms === 2 ? "painted" : "none", plaques, bench: "leather", ...choices };
  return { plan, solid: solidRoom(plan, hung, all), plain: solidRoom(plan, hung, { ...all, broken: false }), boxes: breaksOf(plan, all), plaques };
}
const boxOf = (boxes: readonly Boxed[]) => boxes.find(({ stuff }) => stuff === "wall")!;
const beamOf = (boxes: readonly Boxed[]) => boxes.find(isBeam)!;
/** From the lowest corner of a sheet to its highest. */
const spanOf = ({ o, u, v }: Pick<Sheet, "o" | "u" | "v">): Block => ({ low: o.map((x, k) => x + Math.min(0, u[k]) + Math.min(0, v[k])) as Triple, high: o.map((x, k) => x + Math.max(0, u[k]) + Math.max(0, v[k])) as Triple });
/** Whether two things meet, or come nearer than so much to either side. */
const meet = (a: Block, b: Block, off: number) => [0, 1, 2].every((k) => a.high[k] > b.low[k] - (k === 1 && off > 0 ? 0 : off) && a.low[k] < b.high[k] + (k === 1 && off > 0 ? 0 : off));

/** Whether one of them stands in the way from one place to another: in by one of its sides and out by another. */
const blocks = (box: Block, from: Triple, to: Triple) => {
  const parts = [0, 1, 2].map((i) => [box.low[i], box.high[i]].map((v) => (v - from[i]) / (to[i] - from[i] || 1e-12)).sort((a, b) => a - b));
  return Math.max(0, ...parts.map(([a]) => a)) < Math.min(1, ...parts.map(([, b]) => b));
};

const LOOKS: [string, Look][] = [
  ...Array.from({ length: 30 }, (_, i): [string, Look] => [`${i + 1} works`, { count: i + 1, rooms: i % 3 === 2 || i > 21 ? 2 : 1, plaques: i % 2 ? "below" : "beside" }]),
  ["a few in two rooms", { count: 2, rooms: 2 }],
  ["a window wall", { count: 5, rooms: 1, glass: { garden: true } }],
  ["a window wall in the second room", { count: 9, rooms: 2, glass: { second: { garden: true } } }],
  ["corner windows", { count: 5, rooms: 1, glass: { corners: { west: true, east: true } } }],
  ["all the glass there is", { count: 9, rooms: 2, glass: { garden: true, corners: { west: true, east: true }, second: { garden: true, corners: { west: true, east: true } } } }],
  ["one hung by hand where the pipes were to stand", { count: 5, rooms: 1, pins: (i) => (i === 1 ? { room: 0, wall: "west", s: -3.4, y: 1.5 } : undefined) }],
  ["one hung by hand right under the ceiling", { count: 6, rooms: 1, pins: (i) => (i === 0 ? { room: 0, wall: "north", s: 0.4, y: 2.9 } : undefined) }],
];

describe("what breaks the box of a room", () => {
  it.each(LOOKS)("keeps clear of all that has its place first: %s", (_, look) => {
    const { plan, solid, boxes, plaques } = room(look);
    expect(boxes.length).toBeGreaterThan(0);
    const [first] = plan.rooms, pipes = boxOf(boxes);
    for (const { low, high } of boxes) [0, 2].forEach((k) => expect(low[k] >= first[k ? "cz" : "cx"] - first[k ? "z" : "x"] / 2 - 1e-9 && high[k] <= first[k ? "cz" : "cx"] + first[k ? "z" : "x"] / 2 + 1e-9).toBe(true));
    for (const sheet of solid.sheets) {
      const span = spanOf(sheet), told = `${sheet.stuff} ${sheet.o.map((v) => v.toFixed(2)).join(", ")}`;
      // Nothing reaches into any of them, a wall's own ledge and skirting neither. What is rubbed off their edges lies a little inside.
      expect(boxes.some((box) => meet(span, box, -0.009)), told).toBe(false);
      if (["work", "frame", "mount", "side"].includes(sheet.stuff)) expect(boxes.some((box) => meet(span, box, box === pipes ? CLEAR.work - 0.03 : 0.1)), told).toBe(false);
      if (["card", "glass", "door", "metal"].includes(sheet.stuff) && span.high[1] < 2.6) expect(meet(span, pipes, 0.1), told).toBe(false);
    }
    // A lamp's head turns there, and a glaring patch would lie on what is so near before it. None had to go where another hangs, or where its light does not come to its work.
    solid.spots.forEach(({ at, work, power }, i) => {
      expect(boxes.some((box) => meet({ low: at, high: at }, box, 0.12))).toBe(false);
      expect(solid.spots.slice(0, i).every((other) => Math.hypot(...at.map((v, k) => v - other.at[k])) > 0.12)).toBe(true);
      if (power > 0 && work >= 0) for (const { x, y, z, w, h, nz, nx } of [plan.placements[work]]) for (const s of [-0.5, 0, 0.5]) for (const t of [-0.5, 0, 0.5]) expect(boxes.some((box) => blocks(box, at, [x + s * w * Math.abs(nz), y + t * h, z + s * w * Math.abs(nx)]))).toBe(false);
    });
    for (const { wall, s, y, kind } of marksOf(plan, plaques, [17, 91])) {
      const [a, b] = MARK_KINDS[kind].half, [x, z] = [wall.ox + wall.dx * s, wall.oz + wall.dz * s];
      expect(meet({ low: [x - Math.abs(wall.dx) * a, y - b, z - Math.abs(wall.dz) * a], high: [x + Math.abs(wall.dx) * a, y + b, z + Math.abs(wall.dz) * a] }, pipes, 0.05)).toBe(false);
    }
  });

  it("is a beam, boxed pipes and what goes on from them, but for a low ceiling, one that is a mirror and a room with a window wall: there it is the pipes alone", () => {
    for (const look of [{ count: 7, rooms: 1 }, { count: 12, rooms: 2 }] as const) {
      const { plan, boxes } = room(look), [first] = plan.rooms, beam = beamOf(boxes), pipes = boxOf(boxes);
      expect(boxes).toHaveLength(2 + RUNS.length);
      expect([pipes.high[0] - pipes.low[0], pipes.high[2] - pipes.low[2], pipes.low[1], pipes.high[1]]).toEqual([expect.closeTo(PIPES.deep, 9), expect.closeTo(PIPES.along, 9), 0, first.h]);
      // Beside the opening in the roof, and never over it.
      const { half } = roofOf(first), opening: Block = { low: [first.cx - half[0], 0, first.cz - half[1]], high: [first.cx + half[0], 9, first.cz + half[1]] };
      expect(boxes.some((box) => meet(box, opening, 0.04))).toBe(false);
      expect(first.h - beam.low[1]).toBeCloseTo(BEAM.high, 9);
      expect(breaksOf(plan, { plaques: "beside", ceiling: "mirror" })).toEqual([pipes]);
      const low = { ...plan, rooms: plan.rooms.map((one) => ({ ...one, h: LOWEST - 0.01 })) };
      expect(breaksOf(low, { plaques: "beside" })).toEqual([{ ...pipes, high: [pipes.high[0], LOWEST - 0.01, pipes.high[2]] }]);
      expect(breaksOf(plan, { plaques: "beside", broken: false })).toEqual([]);
    }
    expect(room({ count: 5, rooms: 1, glass: { garden: true } }).boxes).toHaveLength(1);
    // Where every corner has something, there is none of it.
    const { plan } = room({ count: 4, rooms: 1 }), [first] = plan.rooms;
    const full = { ...plan, placements: plan.placements.map((one, i) => ({ ...one, x: first.cx + (i % 2 ? 1 : -1) * (first.x / 2), z: first.cz + (i > 1 ? 1 : -1) * (first.z / 2 - one.w / 2 - 0.2), nx: i % 2 ? -1 : 1, nz: 0 })) };
    expect(breaksOf(full, { plaques: "beside" })).toEqual([]);
  });

  /** Where a ray meets the room first, and which side of the piece it meets. */
  function met(lit: LitRoom, from: Triple, way: Triple): { piece: Piece; far: number; front: boolean } | null {
    let best: { piece: Piece; far: number; front: boolean } | null = null;
    for (const piece of lit.pieces) {
      const n = cross(piece.u, piece.v), down = dot(n, way);
      if (Math.abs(down) < 1e-12) continue;
      const far = dot([piece.o[0] - from[0], piece.o[1] - from[1], piece.o[2] - from[2]], n) / down;
      if (far < 1e-6 || (best && far >= best.far)) continue;
      const q = [0, 1, 2].map((i) => from[i] + way[i] * far - piece.o[i]) as Triple, nn = dot(n, n);
      const s = dot(cross(q, piece.v), n) / nn, t = dot(cross(piece.u, q), n) / nn;
      if (s < 0 || s > 1 || t < 0 || t > 1 || (piece.hole >= 0 && (Math.hypot(2 * s - 1, 2 * t - 1) > 1 || Math.hypot(2 * s - 1, 2 * t - 1) < piece.hole))) continue;
      best = { piece, far, front: down < 0 };
    }
    return best;
  }

  it.each([["across one room", { count: 7, rooms: 1 }], ["along the first of two", { count: 12, rooms: 2 }], ["the pipes alone", { count: 4, rooms: 1, choices: { ceiling: "mirror" } }]] as [string, Look][])("is shut, and seen from its right side: %s", (_, look) => {
    const { plan, solid, boxes } = room(look), lit = litRoom(solid), [{ cx, cz, x, z, h }] = plan.rooms;
    let seed = 11;
    const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const box of boxes) {
      let on = 0;
      for (const eye of [[cx + 0.6, 1.6, cz + 2.8], [cx - 0.9, 1.6, cz - 1.4], [cx + 1.9, 1.6, cz - z / 2 + 0.6], [cx + 0.2, 2.9, cz]] as Triple[])
        // Towards places on it and just beside it, its corners among them.
        for (let i = 0; i < 160; i += 1) {
          const to = [0, 1, 2].map((k) => {
            const [a, b] = [box.low[k] - 0.02, box.high[k] + 0.02], at = chance();
            return at < 0.2 ? a + 0.04 * chance() : at > 0.8 ? b - 0.04 * chance() : a + (b - a) * chance();
          }) as Triple;
          if (Math.abs(to[0] - cx) > x / 2 - 0.001 || Math.abs(to[2] - cz) > z / 2 - 0.001 || to[1] > h - 0.001 || to[1] < 0.001) continue;
          const way = to.map((v, k) => v - eye[k]) as Triple, hit = met(lit, eye, way), told = `towards ${to.map((v) => v.toFixed(3)).join(", ")}`;
          expect(hit, told).not.toBeNull();
          expect(hit!.front, `${hit!.piece.stuff} is seen from behind ${told}`).toBe(true);
          const p = eye.map((v, k) => v + way[k] * hit!.far);
          expect(boxes.some(({ low, high }) => p.every((v, k) => v > low[k] + 0.006 && v < high[k] - 0.006)), `inside one at ${p.map((v) => v.toFixed(3)).join(", ")}`).toBe(false);
          on += Number(p.every((v, k) => v > box.low[k] - 0.013 && v < box.high[k] + 0.013));
        }
      expect(on).toBeGreaterThan(60);
    }
  });

  it("takes its place of the ledges, their strips and the skirting: they run up to it, and none shows an end there", () => {
    const { plan, solid, plain, boxes } = room({ count: 7, rooms: 1 }), [first] = plan.rooms, pipes = boxOf(boxes), beam = beamOf(boxes), under = first.h - LEDGE.under;
    // On the wall the pipes stand against, and a run goes along: so much less of the ledge's face, and of the board below, but for the piece that goes on round the box.
    const west = (sheets: readonly Sheet[], x: number, high: number, thick: number) => sheets.filter(({ o, u, v }) => Math.abs(o[0] - first.cx + first.x / 2 - x) < 1e-6 && Math.abs(u[0]) + Math.abs(v[0]) < 1e-9 && Math.abs(Math.min(o[1], o[1] + v[1]) - high) < 1e-6 && Math.abs(Math.abs(v[1]) - thick) < 1e-6).reduce((sum, { u }) => sum + Math.abs(u[2]), 0);
    const [ledge, board] = [[LEDGE.deep, under - LEDGE.thick, LEDGE.thick], [SKIRT.thick, 0, SKIRT.high]].map(([x, high, thick]) => west(plain.sheets, x, high, thick) - west(solid.sheets, x, high, thick));
    expect(pipes.low[0]).toBeCloseTo(first.cx - first.x / 2, 9);
    expect(ledge).toBeCloseTo(PIPES.along + RUNS[0].long + RUNS[1].long + BEAM.broad - LEDGE.deep, 6);
    expect(board).toBeCloseTo(PIPES.along - SKIRT.thick + SKIRT.thick, 1);
    // An end that is seen is a small upright sheet across the ledge.
    const ends = (sheets: readonly Sheet[]) => sheets.filter(({ stuff, o, u, v }) => stuff === "ceiling" && Math.abs(Math.hypot(...v) - LEDGE.thick) < 1e-9 && Math.abs(Math.hypot(...u) - LEDGE.deep) < 1e-9 && Math.abs(Math.min(o[1], o[1] + v[1]) - under + LEDGE.thick) < 1e-9).length;
    expect(ends(solid.sheets)).toBe(ends(plain.sheets));
    for (const { at, half, group } of solid.strips.filter((one) => one.group === "strips")) {
      const [low, high] = [at.map((v, k) => v - Math.abs(half[k])), at.map((v, k) => v + Math.abs(half[k]))] as [Triple, Triple];
      expect(boxes.some((box) => meet({ low, high }, box, 0)), `${group} at ${at.map((v) => v.toFixed(2)).join(", ")}`).toBe(false);
      expect(Math.hypot(...half)).toBeGreaterThan(0.1);
    }
    expect(beam.high[2]).toBeLessThan(first.cz);
  });

  it("gives its plaster a pattern of its own, by which the shader tells it from the walls and the ceiling, and its hatch a number no other plate has", () => {
    const { solid, plain } = room({ count: 7, rooms: 1 }), plaster = ({ stuff }: Sheet) => stuff === "wall" || stuff === "ceiling";
    expect(plain.sheets.filter(plaster).every(({ at }) => at[0] + Math.max(0, at[2]) < BOXED / 2)).toBe(true);
    const own = solid.sheets.filter((sheet) => plaster(sheet) && sheet.at[0] >= BOXED);
    // Three sides, two edges; four and five or three and three with their corners; and two sides with one edge.
    expect(own.length).toBeGreaterThan(20);
    const lids = (sheets: readonly Sheet[]) => sheets.filter(({ stuff, at }) => stuff === "plate" && Math.round(at[0] / 10) === HATCH.kind);
    expect([lids(solid.sheets).length, lids(plain.sheets).length]).toEqual([5, 0]);
    expect(PHOTO_FRAGMENT.includes(`bool boxed = own > ${f(BOXED / 2)};`)).toBe(true);
  });

  it("has no lamp in it, or right before it: whichever was to hang there moves along its rail, to the nearer side that has one", () => {
    const { plan, solid, boxes } = room({ count: 7, rooms: 1 }), beam = beamOf(boxes), [low, high] = [beam.low[2], beam.high[2]], hangs = plan.rooms[0].h - 0.21;
    const others = solid.spots.filter(({ at, aim }) => Math.abs(aim[0]) > Math.abs(aim[2]) || at[2] > high);
    expect(others.length).toBeGreaterThan(3);
    expect(others.filter(({ at }) => at[2] > low - 0.45 && at[2] < high + 0.45)).toEqual([]);
    for (const way of [1, -1] as const) {
      for (const [z, to] of [[low + 0.02, low - 0.55], [high - 0.02, high + 0.55], [low - 0.1, low - 0.55], [low - 0.6, low - 0.6], [high + 1, high + 1]]) expect(z + way * clearOf([beam], [2, hangs, z], [0, 0, way])).toBeCloseTo(to, 9);
      // The rail ends short of the nearer side.
      const z = low + 0.02;
      expect(z + way * clearOf([beam], [2, hangs, z], [0, 0, way], way > 0 ? [-0.3, 9] : [-9, 0.3])).toBeCloseTo(high + 0.55, 9);
    }
    expect(clearOf([beam], [2, 1.5, low + 0.1], [0, 0, 1])).toBe(0);
    // A beam along the whole of a rail leaves no place on it: the lamp stays between the rail's ends.
    const along: Block = { low: [1.9, beam.low[1], -3], high: [2.1, beam.high[1], 3] };
    for (const z of [-1, 0.2, 1.5]) expect(Math.abs(z + clearOf([along], [2, hangs, z], [0, 0, 1], [-1.7 - z, 1.7 - z]))).toBeLessThanOrEqual(1.7 + 1e-9);
  });

  it("has no beam where the lamps' rail runs in a narrow room: every rail is whole there, and every lamp hangs on one", () => {
    let [narrow, beams] = [0, 0];
    for (const [width, height] of [[1.2, 1.7], [1.4, 1.8], [1.6, 2.08], [1, 0.7]]) {
      for (let count = 1; count <= 8; count += 1) {
        const hung = Array.from({ length: count }, (): SolidWork => ({ width, height, bare: false }));
        const plan = planHanging(hung.map((work) => outerSize(work.width, work.height, FRAMES.black)), { rooms: 1, inGroups: true }), [first] = plan.rooms;
        const choices: SolidChoices = { frames: "black", passage: "none", plaques: "beside", bench: "none" };
        const solid = solidRoom(plan, hung, choices), beam = beamOf(breaksOf(plan, choices)), rail = [first.x, first.z].map((v) => v / 2 - RAIL_OFFSET);
        if (first.x < 5.4 && first.h >= LOWEST) narrow += 1;
        if (beam?.seen[1] === "x-") {
          beams += 1;
          expect(beam.low[0] - (first.cx - rail[0])).toBeGreaterThan(0.07);
        }
        for (const one of solid.sheets.filter(({ stuff }) => stuff === "metal")) {
          const { low, high } = spanOf(one);
          for (const [k, middle, size] of [[0, first.cx, first.x], [2, first.cz, first.z]]) expect(Math.max(middle - low[k], high[k] - middle)).toBeLessThan(size / 2);
        }
        for (const { at } of solid.spots) {
          const [x, z] = [Math.abs(at[0] - first.cx), Math.abs(at[2] - first.cz)];
          expect(Math.min(Math.abs(x - rail[0]), Math.abs(z - rail[1]))).toBeLessThan(0.08);
          expect(x < rail[0] + 0.08 && z < rail[1] + 0.08).toBe(true);
        }
      }
    }
    expect(narrow).toBeGreaterThan(8);
    expect(beams).toBeGreaterThan(2);
  });

  it("throws the shade that the shader reckons for each lamp, and none in a room without a beam or in the second one", () => {
    const place = 10 + RINGS.all;
    expect(STRAIGHT.includes(`much *= 1.0 - smoothstep(0.0, 0.1, dot(d, texelFetch(uPieces, ivec2(i, ${place}), 0).xyz));`)).toBe(true);
    expect(pipesOf([])).toEqual([[0, 1e5, 0], [0, 1e5, 0]]);
    let shaded = 0;
    for (const look of [{ count: 7, rooms: 1 }, { count: 12, rooms: 2 }, { count: 20, rooms: 1 }, { count: 2, rooms: 2 }] as const) {
      const { plan, solid, boxes } = room(look), beam = beamOf(boxes), [first] = plan.rooms, k = beam.seen[1] === "x-" ? 0 : 2;
      expect(pipesOf(boxes)).toEqual([boxOf(boxes).low, boxOf(boxes).high]);
      const spots = aimed(solid.spots, solid.works), numbers = hungNumbers(spots, solid.works, [], solid.spots, spots.map(({ at }) => shadeOf(boxes, first, at)));
      spots.forEach((spot, i) => {
        const out = shadeOf(boxes, first, spot.at);
        expect(boxes.some((box) => meet({ low: spot.at, high: spot.at }, box, 0.12))).toBe(false);
        expect([...numbers.slice((i * HUNG_DOTS + place) * 4, (i * HUNG_DOTS + place) * 4 + 3)]).toEqual(out.map((v) => Math.fround(v)));
        if (Math.abs(spot.at[2] - first.cz) > first.z / 2) return expect(out).toEqual([0, 0, 0]);
        for (const wall of wallsOf(first)) for (let s = 0.05; s < wall.length; s += 0.37) for (let y = 0.1; y < first.h - LEDGE.under; y += 0.19) {
          const p: Triple = [wall.ox + wall.dx * s, y, wall.oz + wall.dz * s], light = spotAt(spot, p, [wall.nx, 0, wall.nz]);
          if (light <= LEAST || (p[k] > beam.low[k] - 1e-6 && p[k] < beam.high[k] + 1e-6)) continue;
          const blocked = blocks(beam, spot.at, p), hides = dot(spot.at.map((v, n) => v - p[n]) as Triple, out) > 0;
          if (blocked) expect(hides).toBe(true);
          // What else is taken away lies higher up than the beam's lower edge, on the wall between the lamp and the beam, where hardly any of its light goes.
          else if (hides) { expect(y).toBeGreaterThan(beam.low[1]); expect(light).toBeLessThan(0.11); }
          shaded += Number(blocked);
        }
      });
    }
    expect(shaded).toBeGreaterThan(20);
  });
});
