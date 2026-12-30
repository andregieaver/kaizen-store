import { describe, expect, it } from "vitest";

import { benchesOf, FRAMES, HANGING, HUNG_CLOSE, outerSize, planHanging, regionOf, wallsOf, type FrameKey, type HangingPlan } from "./hanging";
import { facing, litRoom, readRoom, writeRoom, type LitRoom, type Piece } from "./light-map";
import { PLAQUE, PROUD, RAIL_OFFSET, STICKER, type PassageKey, type Triple } from "./options";
import { PHOTO_FRAGMENT } from "./photo-shaders";
import { BOX_DOTS, BOX_ROW, FAR_ROWS, farSlats, numbersOf, PIECE_DOTS, RAY_WIDTH, raysOf, SLAT_ROW } from "./rays";
import { firstMet } from "./rays-test-support";
import { PARTS } from "./slats";
import { BACKING, beam, BENCH, benchPlace, CARD, CLIMATE, cross, dot, HANDLE, HEAD, HEADS, JAMB, joined, LEAF, leafOf, LEDGE, LEVER, long, MOUNT, PIN, PLATES, roofOf, SIGN, SKIRT, SLAT, SLOT, solidRoom, STAND_OFF, STUFFS, times, unit, WASHED, type Solid, type SolidWork } from "./solid";
import { drawnPieces, HUNG_DOTS, hungNumbers, lightPlace, spotAt } from "./straight";

/**
 * The photoreal room's promises (D1080): the same shapes for the tracer and the browser, every sheet turned to the side a visitor sees it
 * from, no opening walled up, and a sheet of light where no surface reads its neighbour's.
 */

const SIZES: readonly [number, number][] = [[0.5, 0.75], [0.4, 0.6], [1.2, 0.8], [0.9, 0.9], [0.3, 0.4]];
const works = (count: number, bare = false): SolidWork[] => Array.from({ length: count }, (_, i) => ({ width: SIZES[i % 5][0], height: SIZES[i % 5][1], bare }));

/** `broken`: false for what is told of a room's plain box. A beam and boxed pipes cut into it, and move a lamp along: that is told in `breaks.test.ts`. */
function room(count: number, frames: FrameKey = "black", passage: PassageKey = count > 12 ? "black" : "none", plaques: "beside" | "below" = "beside", broken?: false) {
  const hung = works(count);
  const plan = planHanging(hung.map((work) => outerSize(work.width, work.height, FRAMES[frames])), { rooms: passage === "none" ? 1 : 2 });
  return { plan, hung, solid: solidRoom(plan, hung, { frames, passage, plaques, bench: "leather", broken }) };
}

/** The lamps that light something: after them come those that are switched off. */
const burning = ({ spots }: Pick<Solid, "spots">) => spots.filter(({ power, work }) => power > 0 && work >= 0);
/** Those that light a bare stretch of wall. */
const washing = ({ spots }: Pick<Solid, "spots">) => spots.filter(({ power, work }) => power > 0 && work < 0);

const at = (p: Pick<Piece, "o" | "u" | "v">, s: number, t: number): Triple => [0, 1, 2].map((i) => p.o[i] + p.u[i] * s + p.v[i] * t) as Triple;

/** Where a ray meets the room first, by going through every piece. */
function met(lit: LitRoom, from: Triple, way: Triple): { piece: Piece; far: number; n: Triple } | null {
  let best: { piece: Piece; far: number; n: Triple } | null = null;
  for (const piece of lit.pieces) {
    const n = cross(piece.u, piece.v);
    const down = dot(n, way);
    if (Math.abs(down) < 1e-12) continue;
    const far = dot([piece.o[0] - from[0], piece.o[1] - from[1], piece.o[2] - from[2]], n) / down;
    if (far < 1e-6 || (best && far >= best.far)) continue;
    const q: Triple = [0, 1, 2].map((i) => from[i] + way[i] * far - piece.o[i]) as Triple;
    const nn = dot(n, n);
    const s = dot(cross(q, piece.v), n) / nn;
    const t = dot(cross(piece.u, q), n) / nn;
    if (s < 0 || s > 1 || t < 0 || t > 1) continue;
    if (piece.hole >= 0) {
      const r = Math.hypot(2 * s - 1, 2 * t - 1);
      if (r > 1 || r < piece.hole) continue;
    }
    best = { piece, far, n: facing(piece) };
  }
  return best;
}

/** The boards at the foot of the walls: whatever is painted with them and ends so low. */
const skirting = <T extends Pick<Piece, "stuff" | "o" | "u" | "v">>(pieces: readonly T[]) => pieces.filter((one) => one.stuff === "wall" && one.o[1] + Math.max(0, one.u[1]) + Math.max(0, one.v[1]) < SKIRT.high + 1e-9);

describe("the skirting at the foot of every wall", () => {
  it.each([[6, "none"], [20, "black"], [30, "slats"], [14, "painted"]] as const)("runs round every room with %i works, shut in its corners and at its ends (%s)", (count, passage) => {
    const { plan, solid } = room(count, "black", passage, "beside", false);
    const lit = litRoom(solid), leaf = leafOf(plan, "beside");
    const boards = new Set<Piece>(skirting(lit.pieces));
    plan.rooms.forEach((one) => {
      const from: Triple = [one.cx + 0.2, 1.5, one.cz - 0.3];
      const round = (step: number) => [
        ...Array.from({ length: Math.floor(one.x / step) }, (_, i) => -one.x / 2 + (i + 0.37) * step).flatMap((s) => [[s, -one.z / 2], [s, one.z / 2]]),
        ...Array.from({ length: Math.floor(one.z / step) }, (_, i) => -one.z / 2 + (i + 0.37) * step).flatMap((s) => [[-one.x / 2, s], [one.x / 2, s]]),
      ];
      const corners = [-1, 1].flatMap((i) => [-1, 1].flatMap((k) => [0.0005, 0.006, 0.0115, 0.0125, 0.03].flatMap((off) => [[i * (one.x / 2 - off), k * one.z / 2], [(i * one.x) / 2, k * (one.z / 2 - off)]])));
      let seen = 0;
      for (const [x, z] of [...round(0.11), ...corners]) {
        const p: Triple = [one.cx + x, 0, one.cz + z];
        // Not where a wall is open: the way through to the other room, and the service door.
        if (plan.passage && Math.abs(p[0]) < plan.passage.x / 2 + 0.03 && [plan.passage.south, plan.passage.north].some((at) => Math.abs(p[2] - at) < 0.01)) continue;
        if (leaf && Math.hypot(p[0] - leaf.wall.ox - leaf.wall.dx * leaf.at, p[2] - leaf.wall.oz - leaf.wall.dz * leaf.at) < LEAF.wide / 2 + LEAF.frame + 0.03) continue;
        // A little over the floor, on the board's face, and on its upper side.
        for (const y of [0.004, SKIRT.high / 2, SKIRT.high - 0.0005]) {
          const to = met(lit, from, [p[0] - from[0], y - from[1], p[2] - from[2]])!;
          if (to.piece.work >= 0 || !["wall", "floor"].includes(to.piece.stuff)) continue;
          // From above one sees the floor before a board, the board, and never what is behind it.
          expect(to.piece.stuff === "floor" || boards.has(to.piece), `${to.piece.stuff} at ${p.map((v) => v.toFixed(3)).join(", ")}, ${y} high`).toBe(true);
          seen += Number(boards.has(to.piece));
        }
      }
      expect(seen).toBeGreaterThan(100);
    });
  });

  it("is seen from its end where a wall opens to the next room, and nothing hangs so low that it would lie on it", () => {
    const { plan, solid } = room(20);
    const lit = litRoom(solid), boards = skirting(lit.pieces), { x, south, north } = plan.passage!;
    for (const [z, out] of [[south, 1], [north, -1]])
      for (const side of [-1, 1]) {
        const hit = met(lit, [0, SKIRT.high / 2, z + out * SKIRT.thick / 2], [side, 0, 0])!;
        expect(boards).toContain(hit.piece);
        expect(hit.far).toBeCloseTo(x / 2 - 0.004, 9);
      }
    for (const one of solid.sheets.filter(({ stuff }) => stuff === "plate" || stuff === "card")) expect(Math.min(one.o[1], one.o[1] + one.u[1], one.o[1] + one.v[1])).toBeGreaterThan(SKIRT.high + 0.05);
  });

  it("goes on round the corner into a painted passage and right through it: no end is seen there, and no crack where two of them meet", () => {
    const { plan, solid } = room(14, "black", "painted");
    const whole = litRoom(solid), { x, south, north } = plan.passage!, half = x / 2 - PROUD;
    // No bench is to stand in the way.
    const lit = { ...whole, pieces: whole.pieces.filter(({ stuff }) => stuff !== "seat" && stuff !== "steel") };
    const boards = new Set<Piece>(skirting(lit.pieces));
    for (const [z, out] of [[south, 1], [north, -1]])
      for (const side of [-1, 1]) {
        // Nothing is thinner than a board there, seen from before the wall or from the middle of the way through: round the corner itself, half a millimetre to either side of it.
        const edge: Triple = [side * (half - SKIRT.thick), 0, z + out * SKIRT.thick];
        for (const from of [[side * 0.3, 1.5, z + out * 2], [side * 2, 1.5, z + out * 1.5], [-side * 0.9, 1.5, z - out * 0.4]] as Triple[])
          for (const [dx, dz] of [[side * 0.0005, 0], [side * 0.02, 0], [0, -out * 0.0005], [0, -out * 0.02]])
            for (const y of [0.004, SKIRT.high / 2, SKIRT.high - 0.0005]) {
              const p: Triple = [edge[0] + dx, y, edge[2] + dz], way: Triple = [p[0] - from[0], p[1] - from[1], p[2] - from[2]];
              // The face that is turned away from here is not to be seen.
              if ((dx === 0 ? -side * way[0] : out * way[2]) > 0) continue;
              const hit = met(lit, from, way)!;
              expect(boards.has(hit.piece), `${hit.piece.stuff} at ${p.map((v) => v.toFixed(4)).join(", ")} from ${from.join(", ")}`).toBe(true);
              expect(hit.far).toBeCloseTo(1, 9);
            }
        // From above: on the square where the two of them meet, further in and further along the wall.
        for (const [a, b] of [[0.001, 0.001], [0.001, 0.011], [0.006, 0.006], [0.011, 0.001], [0.011, 0.011], [0.006, -0.3], [0.3, 0.006]])
          expect(boards.has(met(lit, [side * (half - SKIRT.thick + a), 1, z + out * b], [0, -1, 0])!.piece), `from above, ${a} and ${b} off the corner`).toBe(true);
      }
  });
});

describe("the room as solid things", () => {
  it.each([
    [6, "black", "none"],
    [12, "white", "slats"],
    [20, "oak", "black"],
    [30, "canvas", "slats"],
    [14, "black", "painted"],
  ] as const)("is shut and seen from its right side with %i works in %s frames (%s)", (count, frames, passage) => {
    const { plan, solid } = room(count, frames, passage);
    const lit = litRoom(solid);
    let seed = 7;
    const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const eyes: Triple[] = plan.rooms.map((one): Triple => [one.cx + 0.3, 1.5, one.cz + 1.1]);
    if (plan.passage) eyes.push([0.2, 1.5, (plan.passage.south + plan.passage.north) / 2]);
    for (const eye of eyes) {
      for (let i = 0; i < 260; i += 1) {
        const [up, round] = [2 * chance() - 1, 2 * Math.PI * chance()];
        const flat = Math.sqrt(1 - up * up);
        const way: Triple = [flat * Math.cos(round), up, flat * Math.sin(round)];
        const hit = met(lit, eye, way);
        expect(hit, `a ray towards ${way.map((v) => v.toFixed(2)).join(", ")} leaves the room`).not.toBeNull();
        expect(dot(hit!.n, way), `${hit!.piece.stuff} is seen from behind towards ${way.map((v) => v.toFixed(2)).join(", ")}`).toBeLessThan(1e-9);
      }
    }
  });

  it("leaves the way through the passage and the opening under the roof's glass free", () => {
    const { plan, solid } = room(20);
    const lit = litRoom(solid);
    const [first, second] = plan.rooms;
    const ahead = met(lit, [0, 1.2, first.cz], [0, 0, -1]);
    // Straight through both doorways to the far wall of the second room, or to the work that hangs on it.
    expect(ahead!.far).toBeGreaterThan(first.cz - (second.cz - second.z / 2) - 0.2);
    const up = met(lit, [first.cx + 0.2, 1.5, first.cz + 0.3], [0, 1, 0]);
    expect(up!.piece.stuff).toBe("pane");
  });

  it("lights floor and ceiling from behind the edges of a passage of black lacquer, and nothing under a bench", () => {
    const { plan, solid } = room(20, "black", "black");
    const lit = litRoom(solid);
    const { x, h, south, north } = plan.passage!;
    const strips = solid.strips.filter((strip) => strip.group === "strips" && strip.at[2] < south && strip.at[2] > north);
    expect(strips).toHaveLength(4);
    for (const { at, way } of strips) {
      // Behind the lining's face, and looking past its edge, a little towards the passage.
      expect(Math.abs(at[0])).toBeGreaterThan(x / 2);
      expect(Math.sign(way[0])).toBe(-Math.sign(at[0]));
      expect(Math.abs(way[1])).toBeGreaterThan(0.95);
      const hit = met(lit, at, way)!;
      expect(hit.piece.stuff).toBe(way[1] < 0 ? "floor" : "lacquer");
      expect(hit.far).toBeLessThan(0.1);
      // Up the lining itself it sends nothing.
      expect(met(lit, at, [0, -Math.sign(way[1]), 0])!.far).toBeLessThan(0.02);
    }
    // From any height in the passage the recess behind the edge is shut, to its ends.
    for (const y of [0.01, 0.04, h - 0.04, h - 0.01]) {
      for (const side of [-1, 1]) {
        for (const along of [0, 0.3, 3, 30]) expect(met(lit, [side * (x / 2 + 0.03), y, (south + north) / 2], [side, 0, along])?.piece.stuff).toBe("steel");
      }
    }
    // Nobody who stands in there or comes that way sees more than what they light: the strips themselves are hidden behind the edge.
    const hidden = lit.pieces.filter((piece) => piece.stuff === "strip");
    expect(hidden).toHaveLength(4);
    for (const strip of hidden)
      for (const eye of [[0, 1.6, (south + north) / 2], [0.8 * (x / 2), 1.2, (south + north) / 2], [-0.8 * (x / 2), 1.75, south - 0.3], [0.5, 1.6, south + 1], [-0.7, 1.4, south + 3]] as Triple[])
        for (const [s, t] of [[0.1, 0.1], [0.5, 0.5], [0.9, 0.95], [0.4, 0.95]]) {
          const to = at(strip, s, t);
          expect(met(lit, eye, unit([to[0] - eye[0], to[1] - eye[1], to[2] - eye[2]]))!.piece.stuff).not.toBe("strip");
        }
    // Under a bench there is its own shadow.
    for (const { at } of solid.strips) for (const bench of benchesOf(plan)) expect(Math.hypot(at[0] - bench.x, at[2] - bench.z)).toBeGreaterThan(0.3);
  });

  it("goes on through a painted passage as the rooms are: their plaster over the same skirting, their ceiling, and no lamp of its own", () => {
    const { plan, solid } = room(14, "black", "painted");
    const lit = litRoom(solid);
    const { x, h, south, north, length } = plan.passage!;
    const middle = (south + north) / 2, half = x / 2 - PROUD;
    const inside = lit.pieces.filter(({ o, u, v }) => [0, 0.5, 1].every((s) => o[2] + u[2] * s + v[2] * s < south + 1e-6 && o[2] + u[2] * s + v[2] * s > north - 1e-6));
    expect(new Set(inside.map(({ stuff }) => stuff))).toEqual(new Set(["floor", "wall", "ceiling"]));
    expect(solid.strips.some(({ at }) => at[2] < south && at[2] > north)).toBe(false);
    // One sheet from mouth to mouth on either side: no seam shows on it, and at each mouth it starts right where the room's own wall is cut.
    for (const side of [-1, 1]) {
      for (const [y, thick] of [[0.02, SKIRT.thick], [1.3, 0], [h - 0.01, 0]]) {
        const hit = met(lit, [0, y, middle], [side, 0, 0])!;
        expect(hit.piece.stuff).toBe("wall");
        expect(hit.far).toBeCloseTo(half - thick, 9);
        expect(long(hit.piece.u)).toBeCloseTo(length + 2 * thick, 9);
      }
      for (const [z, way] of [[south + 0.4, -1], [north - 0.4, 1]]) {
        expect(met(lit, [side * (half + 0.001), 1.2, z], [0, 0, way])!.far).toBeCloseTo(0.4, 6);
        expect(met(lit, [side * (half - 0.001), 1.2, z], [0, 0, way])!.far).toBeGreaterThan(length);
      }
    }
    const over = met(lit, [0.3, 1.5, middle], [0, 1, 0])!;
    expect([over.piece.stuff, over.far]).toEqual(["ceiling", expect.closeTo(h - PROUD - 1.5, 9)]);
  });

  it("aims a spot at every work with nothing in its way, two at a large one and at one that hangs alone, and lights the wall behind each", () => {
    const { plan, solid } = room(20);
    const lit = litRoom(solid);
    expect(solid.strips.filter((strip) => strip.group === "halo")).toHaveLength(80);
    plan.placements.forEach((p, i) => {
      expect(p.index).toBe(i);
      expect(solid.spots.filter((spot) => spot.work === i)).toHaveLength(Math.max(p.w, p.h) > 1.1 || solid.works[i].free! > 1.5 ? 2 : 1);
      expect(solid.spots[i].work).toBe(i);
    });
    for (const { at: from, aim, work } of burning(solid)) {
      const { x, y, z } = plan.placements[work];
      const way = unit([x - from[0], y - from[1], z - from[2]]);
      const hit = met(lit, from, way)!;
      expect(["work", "mount"]).toContain(hit.piece.stuff);
      expect(hit.piece.work).toBe(work);
      // It points a little under the middle and a little beside it, and no further.
      expect(dot(way, aim)).toBeGreaterThan(Math.cos(0.32));
      expect(aim[1]).toBeLessThan(way[1]);
    }
  });

  it("sets no two lamps alike, nor the same lamps in two showrooms, and none in another's way", () => {
    const [one, other] = [20, 12].map((count) => room(count, "black", undefined, "beside", false)).map(({ plan, solid }) =>
      burning(solid).map((spot) => {
        const { x, z, nx, nz } = plan.placements[spot.work];
        // How far along the wall it hangs beside its work.
        return { ...spot, beside: (spot.at[0] - x) * nz - (spot.at[2] - z) * nx };
      }));
    for (const [lamps, count] of [[one, 20], [other, 12]] as const) {
      const beside = lamps.map((lamp) => lamp.beside);
      expect(Math.min(...beside)).toBeLessThan(-0.15);
      expect(Math.max(...beside)).toBeGreaterThan(0.15);
      // But for the second one of a work that hangs alone.
      expect(Math.max(...beside.slice(0, count).map(Math.abs))).toBeLessThan(0.45);
      expect(Math.max(...beside.map(Math.abs))).toBeLessThan(1.36);
      expect(new Set(lamps.map(({ wide }) => wide[0].toFixed(4))).size).toBe(lamps.length);
      lamps.forEach((a, i) => lamps.slice(0, i).forEach((b) => expect(long([a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]])).toBeGreaterThan(0.12)));
    }
    expect(one.slice(0, 5).every((lamp, i) => Math.abs(lamp.beside - other[i].beside) < 0.02)).toBe(false);
  });

  it("lights a work that hangs alone from its left and its right, so that it throws two shadows", () => {
    let pairs = 0;
    for (const count of [1, 4, 7, 12, 22]) {
      const { plan, solid } = room(count);
      solid.works.forEach((work, i) => {
        const lamps = burning(solid).filter((spot) => spot.work === i).map((spot) => dot([spot.at[0] - work.at[0], 0, spot.at[2] - work.at[2]], work.x));
        const { w, h } = plan.placements[i];
        if (Math.max(w, h) > 1.1 || !(work.free! > 1.5)) return;
        pairs += 1;
        expect(lamps).toHaveLength(2);
        expect(Math.abs(lamps[0] - lamps[1])).toBeGreaterThan(0.6);
      });
    }
    expect(pairs).toBeGreaterThan(5);
  });

  it.each([1, 3, 6, 9, 14, 20, 30])("leaves no wall in the dark that is bare for a stretch, and lights none of it like a work (%i works)", (count) => {
    const { plan, solid } = room(count);
    const lamps = washing(solid);
    // A work has next to nothing of them: its own lamps are what it is seen by.
    for (const work of solid.works) expect(lamps.reduce((sum, spot) => sum + spotAt(spot, work.at, [-work.x[2], 0, work.x[0]]), 0)).toBeLessThan(0.105);
    for (const one of plan.rooms) for (const wall of wallsOf(one)) {
      const full = plan.placements.filter((p) => p.room === one.index && p.nx === wall.nx && p.nz === wall.nz).map((p) => ({ s: (p.x - wall.ox) * wall.dx + (p.z - wall.oz) * wall.dz, half: p.w / 2 }));
      const through = plan.passage && wall.dz === 0 && [plan.passage.south, plan.passage.north].some((z) => Math.abs(wall.oz - z) < 1e-6);
      if (through) full.push({ s: wall.length / 2, half: plan.passage!.x / 2 - 0.4 });
      const places = Array.from({ length: Math.floor(wall.length / 0.1) }, (_, k) => 0.05 + k * 0.1).filter((s) => full.every((it) => Math.abs(s - it.s) > it.half + WASHED.clear));
      const lit = places.map((s) => Math.max(...[1.2, 1.6, 2, 2.4].map((y) => lamps.reduce((sum, spot) => (Math.abs(spot.at[2] - one.cz) < one.z / 2 ? sum + spotAt(spot, [wall.ox + wall.dx * s, y, wall.oz + wall.dz * s], [wall.nx, 0, wall.nz]) : sum), 0))));
      // Whatever is bare for a metre and a half in one piece has a lamp that points at it.
      const stretches = places.reduce<number[][]>((all, s, k) => (k && s - places[k - 1] < 0.11 ? [...all.slice(0, -1), [...all[all.length - 1], lit[k]]] : [...all, [lit[k]]]), []);
      stretches.filter((lit) => lit.length > 15).forEach((lit, k) => expect(Math.max(...lit), `stretch ${k} of ${wall.name} in ${one.index}`).toBeGreaterThan(WASHED.much));
      // It is lightest high up, near the lamp: there too it is a fraction of a pool round a work.
      for (const much of lit) expect(much).toBeLessThan(4.7 * WASHED.much);
    }
  });

  it("has lamps of five sorts, all of them among any five that hang side by side", () => {
    const { solid } = room(20);
    const lamps = solid.spots.slice(0, 20);
    const beside = (k: number) => lamps.slice(k, k + 5);
    for (let k = 0; k + 5 <= lamps.length; k += 1) {
      // One with a flap before it and one that is old and warm, never the same one.
      expect(beside(k).filter((lamp) => lamp.cut !== 0)).toHaveLength(1);
      expect(beside(k).filter((lamp) => lamp.warm > 0)).toHaveLength(1);
      expect(beside(k).filter((lamp) => lamp.cut !== 0 && lamp.warm > 0)).toHaveLength(0);
    }
    // A lens for floods lights far more of the wall than an old one, on works of any size.
    const wide = lamps.map((lamp) => lamp.wide[0]);
    expect(Math.max(...wide) / Math.min(...wide)).toBeGreaterThan(1.9);
  });

  it.each([6, 9, 11, 14, 20, 27, 30])("hangs no two lamps across each other in a corner of the track, and leaves two or three where they hung, switched off (%i works)", (count) => {
    const { plan, solid } = room(count);
    // Where each head hangs on its rail, and which way the work or the floor it is turned to lies.
    const heads = solid.spots.map(({ at: from, aim, work }) => ({ x: from[0] - HEAD.light * aim[0], z: from[2] - HEAD.light * aim[2], room: plan.rooms.findIndex((one) => Math.abs(from[0] - one.cx) < one.x / 2 && Math.abs(from[2] - one.cz) < one.z / 2), work }));
    const lit_ = burning(solid).length + washing(solid).length, off = heads.slice(lit_);
    expect(off).toHaveLength(plan.rooms.length + 1);
    expect(off.every(({ work }) => work === -1)).toBe(true);
    heads.forEach((a, i) => heads.slice(0, i).forEach((b) => {
      if (a.room !== b.room) return;
      const [p, q] = [a, b].map(({ work }) => plan.placements[work]);
      if (!p || !q || p.nx !== q.nx || p.nz !== q.nz) expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.work} and ${b.work}`).toBeGreaterThan(0.4);
    }));
    for (const { x, z, room: k } of heads) {
      const one = plan.rooms[k];
      const [dx, dz] = [one.x / 2 - Math.abs(x - one.cx), one.z / 2 - Math.abs(z - one.cz)];
      expect(Math.min(dx, dz)).toBeCloseTo(1.25, 6);
    }
    // One that is off has no lens that shines, and lights nothing.
    const lit = litRoom(solid);
    expect(lit.pieces.filter(({ stuff }) => stuff === "lens")).toHaveLength(lit_);
    for (const piece of drawnPieces(lit, solid.works, plan.rooms))
      for (const packed of piece.near.slice(0, 3)) for (const k of [0, 8, 16]) expect((packed >> k) & 255).toBeLessThanOrEqual(lit_);
  });

  it("hangs one lamp, and not two in one place, over a large work that hangs beyond the rail's end", () => {
    for (const count of [6, 9, 11, 12]) {
      const hung = Array.from({ length: count }, (): SolidWork => ({ width: 0.6, height: 1.2, bare: false }));
      const plan = planHanging(hung.map((work) => outerSize(work.width, work.height, FRAMES.black)), { rooms: 1 });
      const spots = burning(solidRoom(plan, hung, { frames: "black", passage: "none", plaques: "beside" }));
      expect(spots.length).toBeGreaterThan(count);
      spots.forEach((a, i) => spots.slice(0, i).forEach((b) => expect(long([a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]])).toBeGreaterThan(0.12)));
    }
  });

  it("gives each work of a block a lamp clear of the others', and a plaque beside the work or under it that lies over nothing", () => {
    // Two rows of three, close along the wall where the plaques hang under them, a large one beside them, and one above it.
    const hung: SolidWork[] = [...Array.from({ length: 6 }, () => ({ width: 0.4, height: 0.4, bare: true })), { width: 1.2, height: 0.7, bare: true }, { width: 0.4, height: 0.3, bare: true }];
    for (const [plaques, step] of [["beside", 0.75], ["below", 0.5]] as const) {
      const at = [...[0, 1].flatMap((row) => [0, 1, 2].map((column) => ({ s: -2 + column * step, y: 1 + row * 0.8 }))), { s: 1.6, y: 1.1 }, { s: 1.6, y: 2 }];
      const plan = planHanging(hung.map(({ width, height }, i) => ({ w: width, h: height, pin: { room: 0, wall: "north" as const, ...at[i] } })), plaques === "below" ? HUNG_CLOSE : {});
      plan.placements.forEach((p, i) => expect([p.x, p.y]).toEqual([expect.closeTo(at[i].s, 9), at[i].y]));
      const solid = solidRoom(plan, hung, { frames: "canvas", passage: "none", plaques });
      const [spots, { works }] = [burning(solid), solid];
      expect(spots).toHaveLength(9);
      spots.forEach((a, i) => spots.slice(0, i).forEach((b) => expect(long([a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]])).toBeGreaterThan(0.12)));
      for (const spot of spots) expect(Math.abs(spot.at[0] - plan.placements[spot.work].x)).toBeLessThan(0.7);
      // A sold work's sticker over its plaque ends where the work does: another may hang right above it.
      if (plaques === "beside") for (const { half, card } of works) expect(card[1] + CARD.high / 2 + STICKER.gap + STICKER.high).toBeLessThanOrEqual(half[1] + 1e-9);
      // Each plaque's box against every work and every other plaque.
      const boxes = works.flatMap(({ half, card }, i) => [{ x: at[i].s, y: at[i].y, w: half[0], h: half[1] }, { x: at[i].s + card[0], y: at[i].y + card[1], w: PLAQUE.wide / 2, h: CARD.high / 2 }]);
      boxes.forEach((a, i) => boxes.slice(0, i).forEach((b) => expect(Math.max(Math.abs(a.x - b.x) - a.w - b.w, Math.abs(a.y - b.y) - a.h - b.h)).toBeGreaterThan(0.01)));
    }
  });

  it("lights a work beside the passage from its own room, and keeps its plaque and its lamp out of the opening", () => {
    const pins = [[0, 2.2], [0, -2.2], [1, 2.2], [1, -2.2]].map(([room, s]) => ({ room, wall: "passage" as const, s, y: 1.5 }));
    for (const plaques of ["beside", "below"] as const) {
      const works = [...pins.map((pin) => ({ w: 0.7, h: 0.6, pin })), ...Array.from({ length: 6 }, () => ({ w: 0.7, h: 0.6 }))];
      const plan = planHanging(works, { rooms: 2, ...(plaques === "below" ? HUNG_CLOSE : {}) });
      const { spots, sheets } = solidRoom(plan, works.map(({ w, h }) => ({ width: w, height: h, bare: true })), { frames: "canvas", passage: "black", plaques });
      const { south, north, x } = plan.passage!;
      plan.placements.slice(0, 4).forEach((p, i) => {
        expect([p.room, p.z]).toEqual(i < 2 ? [0, south] : [1, north]);
        const { at: from, aim } = spots[i];
        // Before the wall, over the floor of the room the work hangs in, and turned to the wall.
        expect(Math.sign(from[2] - p.z)).toBe(p.nz);
        expect(regionOf(plan, from[0], from[2])).toBe(p.room);
        expect(aim[2] * p.nz).toBeLessThan(0);
      });
      // Nothing that hangs on those walls reaches into the opening: neither a work nor a card.
      const cards = sheets.filter(({ stuff, o }) => (stuff === "card" || stuff === "work") && (Math.abs(o[2] - south) < 0.1 || Math.abs(o[2] - north) < 0.1));
      expect(cards.length).toBeGreaterThanOrEqual(8);
      for (const card of cards) for (const [s, t] of [[0, 0], [1, 0], [0, 1], [1, 1]]) expect(Math.abs(at(card, s, t)[0])).toBeGreaterThan(x / 2 + 0.02);
    }
  });

  it("keeps the switch by the passage clear of a label under the work that hangs there, and of its sticker", () => {
    for (const y of [1.4, 1.5, 1.6]) {
      const works = [{ w: 0.337, h: 0.46, pin: { room: 0, wall: "passage" as const, s: -1.4185, y } }, ...Array.from({ length: 6 }, () => ({ w: 0.7, h: 0.6 }))];
      const plan = planHanging(works, { rooms: 2, ...HUNG_CLOSE });
      const { sheets, works: hung } = solidRoom(plan, works.map(({ w, h }) => ({ width: w, height: h, bare: true })), { frames: "canvas", passage: "black", plaques: "below" });
      const [p, { card }] = [plan.placements[0], hung[0]];
      const label = { x: p.x + p.nz * card[0], y: p.y + card[1] };
      const plates = sheets.filter(({ stuff, o, v }) => stuff === "plate" && Math.abs(o[2] - p.z) < 0.02 && Math.abs(v[1]) > 0.05);
      expect(plates.length).toBeGreaterThan(0);
      for (const plate of plates) {
        const [x, high] = at(plate, 0.5, 0.5);
        expect(Math.max(Math.abs(x - label.x) - PLAQUE.wide / 2, Math.abs(high - label.y) - CARD.high / 2)).toBeGreaterThan(0.04 + STICKER.gap + STICKER.high);
      }
    }
  });

  /** What all lamps together throw on the middle of each work: 1 is what the lamps over a work that hangs alone do. */
  const thrownOn = (plan: HangingPlan, { spots }: Solid) =>
    plan.placements.map((p) =>
      spots.reduce((sum, { at: from, aim, side, wide, power }) => {
        const to: Triple = [p.x - from[0], p.y - from[1], p.z - from[2]], far = long(to), z = dot(to, aim) / far;
        return sum + (power * beam(dot(to, side) / far / z / wide[0], dot(to, cross(aim, side)) / far / z / wide[1], z) * -(to[0] * p.nx + to[2] * p.nz)) / far ** 3;
      }, 0));

  it("lights a block of small works no more than a large one that hangs beside it", () => {
    const small = Array.from({ length: 8 }, (_, i) => ({ w: 0.36, h: 0.3, pin: { room: 0, wall: "north" as const, s: -2.4 + (i % 4) * 0.44, y: i < 4 ? 1.2 : 1.8 } }));
    const plan = planHanging([...small, { w: 1.6, h: 1.1, pin: { room: 0, wall: "north", s: 0.9, y: 1.5 } }], HUNG_CLOSE);
    const lit = thrownOn(plan, solidRoom(plan, plan.placements.map(({ w, h }) => ({ width: w, height: h, bare: true })), { frames: "canvas", passage: "none", plaques: "below" }));
    for (const light of lit) expect(light).toBeGreaterThan(0.7);
    for (const light of lit) expect(light).toBeLessThan(1.6);
    expect(Math.max(...lit) / lit[8]).toBeLessThan(1.35);
  });

  it("lights works that hang close in groups as much as one that hangs alone", () => {
    const items = [...Array.from({ length: 9 }, () => ({ w: 0.45, h: 0.6 })), { w: 1.6, h: 1.1 }];
    const plan = planHanging(items, { inGroups: true });
    const lit = thrownOn(plan, solidRoom(plan, items.map(({ w, h }) => ({ width: w, height: h, bare: true })), { frames: "canvas", passage: "none", plaques: "below" }));
    for (const light of lit) expect(light).toBeGreaterThan(0.65);
    for (const light of lit) expect(light).toBeLessThan(1.3);
  });

  it("keeps the opening in the ceiling clear of the rails, in the smallest room too, and as large as ever in any other", () => {
    for (const plan of [planHanging([{ w: 0.6, h: 0.8 }], { inGroups: true }), room(6).plan, room(20).plan])
      for (const one of plan.rooms) {
        const [across, deep] = roofOf(one).half;
        expect(one.x / 2 - RAIL_OFFSET - across).toBeGreaterThan(0.1 - 1e-9);
        expect(one.z / 2 - RAIL_OFFSET - deep).toBeGreaterThan(0.1 - 1e-9);
        if (one.x >= HANGING.minWidth) expect([across, deep]).toEqual([one.x * 0.18, one.z * 0.31]);
      }
  });

  it("lays the strips on the ledges in lengths, with a dark joint between two and more dark in a corner, none much weaker than the next", () => {
    const { plan, solid } = room(6, "black", "none", "beside", false);
    const [one] = plan.rooms;
    const ledge = solid.strips.filter((strip) => strip.group === "strips" && strip.at[1] > one.h - 0.3);
    // One wall's strips look the same way.
    const walls = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => ledge.filter((strip) => strip.way[0] * x + strip.way[2] * z > 0.9).map((strip) => {
      const [middle, half, end, mid] = x === 0 ? [strip.at[0], Math.abs(strip.half[0]), one.x / 2, one.cx] : [strip.at[2], Math.abs(strip.half[2]), one.z / 2, one.cz];
      return { from: middle - mid - half, to: middle - mid + half, end, power: strip.power };
    }).sort((a, b) => a.from - b.from));
    for (const wall of walls) {
      expect(wall.length).toBeGreaterThan(1);
      expect(wall[0].from + wall[0].end).toBeGreaterThan(0.07);
      expect(wall[0].from + wall[0].end).toBeLessThan(0.2);
      expect(wall.at(-1)!.end - wall.at(-1)!.to).toBeGreaterThan(0.07);
      for (const { from, to, power } of wall) {
        expect(to - from).toBeGreaterThan(1.4);
        expect(to - from).toBeLessThan(3.2);
        expect(Math.abs(power - 1)).toBeLessThan(0.07);
      }
      wall.slice(1).forEach((strip, k) => {
        expect(strip.from - wall[k].to).toBeCloseTo(0.04, 3);
        expect(strip.power).not.toBe(wall[k].power);
      });
    }
  });

  /** The fronts of one kind of plate, which the shader knows by a pattern told from their middle, ten metres off for each kind. */
  const fronts = <T extends Pick<Piece, "stuff" | "at" | "u">>(sheets: readonly T[], kind: keyof typeof PLATES) => sheets.filter(({ stuff, at: [x], u }) => stuff === "plate" && Math.abs(x + long(u) / 2 - 10 * PLATES[kind]) < 0.01);

  it("hangs a sign over the service door, wherever that is, and over nothing else", () => {
    const walls = new Set<string>();
    for (const [count, passage, plaques] of [[2, "none", "beside"], [4, "none", "beside"], [6, "none", "below"], [9, "none", "beside"], [14, "black", "beside"], [20, "painted", "below"], [30, "slats", "beside"]] as const) {
      const { plan, solid } = room(count, "black", passage, plaques), leaf = leafOf(plan, plaques), signs = fronts(solid.sheets, "wayOut");
      expect(signs, `${count} works`).toHaveLength(leaf ? 1 : 0);
      if (!leaf) continue;
      const { wall, at: middle } = leaf, [{ o, u, v }] = signs;
      walls.add(wall.name);
      const along = ([x, , z]: Triple) => (x - wall.ox) * wall.dx + (z - wall.oz) * wall.dz, off = ([x, , z]: Triple) => (x - wall.ox) * wall.nx + (z - wall.oz) * wall.nz;
      expect(along(at({ o, u, v }, 0.5, 0.5))).toBeCloseTo(middle, 6);
      // It was hung by eye, a hair off level, but its middle is where it belongs.
      const [, high] = at({ o, u, v }, 0.5, 0.5), edge = at({ o, u, v }, 0.5, 1), [, top] = edge;
      expect(high).toBeCloseTo(LEAF.high + LEAF.frame + SIGN.over + SIGN.half[1], 6);
      expect(off(o)).toBeCloseTo(SIGN.off + SIGN.thick, 6);
      // Its box begins where the pane ends and stands out further than that, and over it there is room under the ledge.
      const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
      const [box] = solid.sheets.filter((one) => one.stuff === "plate" && near(long(one.v), SIGN.box.high) && near(off(one.o), SIGN.box.deep) && near(along(at(one, 0.5, 0)), along(edge)) && near(at(one, 0.5, 0)[1], top));
      expect(long(box.u)).toBeCloseTo(2 * (SIGN.half[0] + SIGN.box.out), 6);
      expect(top + SIGN.box.high).toBeLessThan(plan.rooms[0].h - LEDGE.under - LEDGE.thick);
      // Whoever looks up at it from the middle of the room sees it.
      const [one] = plan.rooms, eye: Triple = [one.cx, 1.6, one.cz], seen = at({ o, u, v }, 0.5, 0.5);
      expect(fronts([met(litRoom(solid), eye, [seen[0] - eye[0], seen[1] - eye[1], seen[2] - eye[2]])!.piece], "wayOut"), `${count} works`).toHaveLength(1);
    }
    expect(walls.size).toBeGreaterThan(1);
  });

  it("gives a single room a climate box, at the height of an eye by a corner and clear of the door", () => {
    for (const count of [4, 6]) {
      const { plan, solid } = room(count), [only] = plan.rooms, boxes = fronts(solid.sheets, "climate");
      expect(plan.rooms).toHaveLength(1);
      expect(boxes).toHaveLength(1);
      const [x, y, z] = at(boxes[0], 0.5, 0.5), sides = [only.x / 2 - Math.abs(x - only.cx), only.z / 2 - Math.abs(z - only.cz)];
      expect(y).toBeCloseTo(CLIMATE.high, 3);
      expect(Math.min(...sides)).toBeLessThan(0.05);
      expect(Math.max(...sides)).toBeLessThan(0.45);
      const { wall, at: middle } = leafOf(plan, "beside")!;
      if ((x - wall.ox) * wall.nx + (z - wall.oz) * wall.nz < 0.1) expect(Math.abs((x - wall.ox) * wall.dx + (z - wall.oz) * wall.dz - middle)).toBeGreaterThan(LEAF.wide / 2 + LEAF.frame + CLIMATE.half[0]);
    }
  });

  it("screws the smoke detector and the air slot to the ceiling, never into the lamps' rail, in the narrowest rooms too", () => {
    const seen = new Set<number>();
    for (let count = 1; count <= 12; count += 1) {
      for (const [width, height] of [[0.5, 0.7], [1, 0.7], [1.4, 1.8]]) {
        const hung = Array.from({ length: count }, (): SolidWork => ({ width, height, bare: false }));
        const plan = planHanging(hung.map((work) => outerSize(work.width, work.height, FRAMES.black)), { rooms: 1, inGroups: true }), [{ x, cx, h }] = plan.rooms;
        const { sheets } = solidRoom(plan, hung, { frames: "black", passage: "none", plaques: "beside", bench: "none" });
        const overhead = sheets.filter((one) => ["plate", "slot"].includes(one.stuff) && one.o[1] > h - 0.05), opening = roofOf(plan.rooms[0]).half[0];
        expect(overhead.length).toBeGreaterThan(10);
        // The camera's foot is in a corner, beyond the rail.
        const inside = overhead.flatMap((one) => [0, 1].map((k) => Math.abs(one.o[0] + k * (one.u[0] + one.v[0]) - cx))).filter((far) => far < x / 2 - 0.9);
        expect(Math.min(...inside)).toBeGreaterThan(opening);
        expect(inside.filter((far) => Math.abs(far - (x / 2 - RAIL_OFFSET)) < 0.018)).toEqual([]);
        // Nor on both sides of it.
        expect(Math.max(...inside) < x / 2 - RAIL_OFFSET || Math.min(...inside) > x / 2 - RAIL_OFFSET).toBe(true);
        seen.add(x);
      }
    }
    expect([...seen]).toEqual(expect.arrayContaining([5, 5.25]));
  });

  it("never turns two heads into each other in a corner, however many works hang in rows there", () => {
    let rows = 0;
    for (const [count, width, height, sizes] of [[16, 0.35, 0.5, 3], [20, 0.3, 0.5, 3], [20, 0.4, 0.35, 2], [24, 0.2, 0.5, 2], [24, 0.2, 0.65, 3], [30, 0.5, 0.35, 2]]) {
      const hung = Array.from({ length: count }, (_, i): SolidWork => ({ width: width * (1 + (i % sizes) / 2), height, bare: false }));
      const plan = planHanging(hung.map((work) => outerSize(work.width, work.height, FRAMES.black)), { rooms: 1, inGroups: true, ...HUNG_CLOSE });
      const { spots } = solidRoom(plan, hung, { frames: "black", passage: "none", plaques: "below", bench: "none" });
      rows += plan.placements.filter((one) => one.rows).length;
      const heads = spots.map(({ at: from, aim }) => from.map((v, k) => v - HEAD.light * aim[k]) as Triple);
      for (const [i, a] of heads.entries()) for (const b of heads.slice(0, i)) expect(Math.hypot(a[0] - b[0], a[2] - b[2])).toBeGreaterThan(0.149);
    }
    expect(rows).toBeGreaterThan(20);
  });

  it("puts no sockets on both sides of a corner", () => {
    for (const [count, plaques] of [[1, "beside"], [2, "beside"], [4, "beside"], [6, "below"], [9, "beside"], [16, "below"]] as const) {
      const middles = fronts(room(count, "black", "none", plaques).solid.sheets, "socket").map((one) => at(one, 0.5, 0.5));
      expect(middles.length, `${count} works`).toBeGreaterThan(1);
      middles.forEach((one, i) => middles.slice(i + 1).forEach((other) => expect(Math.hypot(one[0] - other[0], one[2] - other[2]), `${count} works`).toBeGreaterThan(2)));
    }
  });

  it("has a camera in every room that no lamp shines through", () => {
    const { plan, solid } = room(20, "black", "black", "beside", false);
    const lit = litRoom(solid);
    for (const one of plan.rooms) {
      const under: Triple = [one.cx + 0.62 - one.x / 2 + 0.01, 1.5, one.cz + 0.62 - one.z / 2 + 0.01];
      const over = met(lit, under, [0, 1, 0])!;
      expect(over.piece.stuff).toBe("rubber");
      expect(1.5 + over.far).toBeCloseTo(one.h - 0.043, 6);
    }
    // From every lamp to its work the way is free: the camera hangs closer to the wall than the lamps, and higher than their light goes.
    for (const spot of burning(solid)) {
      const { x, y, z } = plan.placements[spot.work];
      expect(["work", "mount"]).toContain(met(lit, spot.at, unit([x - spot.at[0], y - spot.at[1], z - spot.at[2]]))!.piece.stuff);
    }
  });

  it("sets a bench down on four legs, a little askew, as somebody would", () => {
    for (const count of [6, 20]) {
      const { plan, solid } = room(count);
      const lit = litRoom(solid);
      benchesOf(plan).forEach((bench, i) => {
        const { o, x, z } = benchPlace(bench, i);
        expect(Math.hypot(o[0] - bench.x, o[2] - bench.z)).toBeLessThan(0.03);
        const straight = Math.max(Math.abs(z[0]), Math.abs(z[2]));
        // Some two degrees where it stands free, and less than one along a wall.
        expect(straight).toBeGreaterThan(Math.cos(bench.inTheWay ? 0.04 : 0.0175));
        expect(straight).toBeLessThan(bench.inTheWay ? Math.cos(0.025) : 1);
        const on = (across: number, high: number, along: number): Triple => [0, 1, 2].map((k) => o[k] + across * x[k] + along * z[k] + (k === 1 ? high : 0)) as Triple;
        // From above there is nothing but leather, as far as the bench reaches, and then the floor.
        for (const [across, along] of [[0, 0], [0.23, 0.77], [-0.23, 0.3]]) expect(met(lit, on(across, 1.2, along), [0, -1, 0])?.piece.stuff).toBe("seat");
        expect(met(lit, on(BENCH.half[0] + 0.01, 1.2, 0), [0, -1, 0])?.piece.stuff).toBe("floor");
        for (const end of [-BENCH.legs[1], BENCH.legs[1]]) {
          // Low over the floor there is air under the middle of an end, and steel where a leg stands, about as broad as it is.
          const from = end - 0.2;
          expect(met(lit, on(0, 0.05, from), z)!.far).toBeGreaterThan(0.25);
          for (const side of [-BENCH.legs[0], BENCH.legs[0]]) for (const aside of [-0.7, 0, 0.7]) {
            const leg = met(lit, on(side + aside * BENCH.leg, 0.05, from), z)!;
            expect(leg.piece.stuff).toBe("steel");
            expect(Math.abs(leg.far - 0.2 + BENCH.leg)).toBeLessThan(0.3 * BENCH.leg);
          }
        }
        // Between the floor and the cushion one sees through under it.
        expect(met(lit, on(-0.3, (BENCH.high - BENCH.thick) / 2, 0), x)!.far).toBeGreaterThan(0.3 + BENCH.half[0]);
        // Nothing of it is in a wall.
        for (const s of [-1, 1]) for (const e of [-1, 1]) expect(plan.rooms.some((one) => {
          const at = on(s * BENCH.half[0], 0, e * BENCH.half[1]);
          return Math.abs(at[0] - one.cx) < one.x / 2 - 0.05 && Math.abs(at[2] - one.cz) < one.z / 2 - 0.05;
        })).toBe(true);
      });
    }
  });

  it("gives the first room a service door clear of works, plaques and corners, and a work that is hung there has its way", () => {
    const levers = (solid: ReturnType<typeof room>["solid"]) => solid.sheets.filter((sheet) => sheet.stuff === "plate" && Math.floor(sheet.at[0] / 10 + 0.5) === LEVER);
    for (const [count, plaques] of [[4, "beside"], [6, "below"], [14, "beside"], [20, "beside"]] as const) {
      const { plan, hung, solid } = room(count, "black", undefined, plaques);
      const [one] = plan.rooms;
      const leaf = leafOf(plan, plaques);
      expect(levers(solid)).toHaveLength(leaf ? 123 : 0);
      if (!leaf) continue;
      const { wall, at, hinge } = leaf;
      const near = Math.min(at, wall.length - at) - LEAF.wide / 2;
      expect(near).toBeGreaterThan(0.2);
      expect(near).toBeLessThan(0.8);
      for (const p of plan.placements.filter((q) => q.room === one.index && q.nx === wall.nx && q.nz === wall.nz)) {
        const beside = Math.abs((p.x - wall.ox) * wall.dx + (p.z - wall.oz) * wall.dz - at) - (p.w + LEAF.wide) / 2;
        expect(beside).toBeGreaterThan(0.3);
      }
      // Its lever is on the side away from the hinges, within the leaf, and stands out of the wall by a hand's breadth at most.
      for (const { o, u, v } of levers(solid)) {
        for (const p of [o, [o[0] + u[0] + v[0], o[1] + u[1] + v[1], o[2] + u[2] + v[2]]]) {
          const along = (p[0] - wall.ox) * wall.dx + (p[2] - wall.oz) * wall.dz - at;
          expect(-along * hinge).toBeGreaterThan(0.2);
          expect(Math.abs(along)).toBeLessThan(LEAF.wide / 2 - 0.02);
          expect((p[0] - wall.ox) * wall.nx + (p[2] - wall.oz) * wall.nz).toBeLessThan(0.08);
        }
      }
      const moved = { ...plan, placements: plan.placements.map((p, i) => (i > 0 ? p : { ...p, room: one.index, nx: wall.nx, nz: wall.nz, x: wall.ox + at * wall.dx, z: wall.oz + at * wall.dz })) };
      const next = leafOf(moved, plaques);
      expect(next && next.wall.name === wall.name && Math.abs(next.at - at) < LEAF.wide).toBeFalsy();
      expect(levers(solidRoom(moved, hung, { frames: "black", passage: "none", plaques }))).toHaveLength(next ? 123 : 0);
    }
    expect([4, 6, 14, 20].some((count) => leafOf(room(count).plan, "beside") !== null)).toBe(true);
  });

  it("gives the door a handle of round steel, from its neck round a bend, along the bar and back towards the leaf: closed all round, and as thick everywhere", () => {
    const { round, off, long: reach, bend, ends, thick } = HANDLE, low = off - bend;
    for (const count of [6, 20]) {
      const { plan, solid } = room(count), lit = litRoom(solid), { wall, at, hinge } = leafOf(plan, "beside")!;
      const steel = { ...lit, pieces: lit.pieces.filter((piece) => piece.stuff === "plate" && Math.floor(piece.at[0] / 10 + 0.5) === LEVER) };
      // Its middle line: how far from the neck towards the hinges, how far out from the leaf, and which way it runs there.
      const line: [number, number, number, number][] = [];
      for (let k = 0; k <= 10; k += 1) {
        const [c, d, t] = [Math.cos((k * Math.PI) / 20), Math.sin((k * Math.PI) / 20), (k + 0.5) / 11];
        line.push([0, thick + (low - thick) * t, 0, 1], [bend * (1 - c), low + bend * d, d, c], [bend + (reach - 2 * bend) * t, off, 1, 0], [reach - bend * (1 - d), low + bend * c, c, -d], [reach, ends + (low - ends) * t, 0, -1]);
      }
      const first = at - hinge * (LEAF.wide / 2 - LEAF.in);
      const turned = (along: number, up: number, out: number): Triple => [along * hinge * wall.dx + out * wall.nx, up, along * hinge * wall.dz + out * wall.nz];
      for (const [along, out, tx, tz] of line) {
        const [mx, my, mz] = turned(along, LEAF.lever, out - LEAF.back), middle: Triple = [wall.ox + first * wall.dx + mx, my, wall.oz + first * wall.dz + mz];
        for (let k = 0; k < 24; k += 1) {
          const [c, d] = [Math.cos(((k + 0.3) * Math.PI) / 12), Math.sin(((k + 0.3) * Math.PI) / 12)], away = turned(-tz * c, d, tx * c), far = 1.4 * round;
          const hit = met(steel, middle.map((v, i) => v + away[i] * far) as Triple, times(away, -1));
          expect(hit, `${along.toFixed(3)} along, ${out.toFixed(3)} out`).not.toBeNull();
          expect(dot(hit!.n, away)).toBeGreaterThan(0);
          expect((far - hit!.far) / round).toBeGreaterThan(0.88);
          expect((far - hit!.far) / round).toBeLessThan(1.06);
        }
      }
      // And two hinges on the seam at the other side, which stand out before the frame.
      const pins = lit.pieces.filter((piece) => piece.stuff === "plate" && Math.floor(piece.at[0] / 10 + 0.5) === LEVER + 1);
      expect(pins).toHaveLength(20);
      for (const { o, u, v } of pins) {
        const p = [0, 1, 2].map((i) => o[i] + (u[i] + v[i]) / 2), along = ((p[0] - wall.ox) * wall.dx + (p[2] - wall.oz) * wall.dz - at) * hinge, out = (p[0] - wall.ox) * wall.nx + (p[2] - wall.oz) * wall.nz;
        expect(Math.abs(along - LEAF.wide / 2 - PIN.out)).toBeLessThan(PIN.round);
        expect(Math.abs(out - LEAF.proud - PIN.before)).toBeLessThan(PIN.round);
        expect(Math.min(Math.abs(p[1] - PIN.from), Math.abs(LEAF.high - PIN.from - p[1]))).toBeLessThan(PIN.half + 1e-9);
      }
    }
  });

  it("hangs the door in a frame that closes round it: every look at it ends on its own pieces, and the wall is open behind them alone", () => {
    for (const count of [4, 6, 20]) {
      const { plan, solid } = room(count);
      const leaf = leafOf(plan, "beside");
      if (!leaf) continue;
      const { wall, at } = leaf;
      const of = (p: readonly number[]) => [(p[0] - wall.ox) * wall.dx + (p[2] - wall.oz) * wall.dz - at, p[1], (p[0] - wall.ox) * wall.nx + (p[2] - wall.oz) * wall.nz];
      const [broad, over, close] = [LEAF.wide / 2 + LEAF.frame, LEAF.high + LEAF.frame, 1e-9];
      const reach = ({ o, u, v }: (typeof solid.sheets)[number]) => [o, o.map((c, k) => c + u[k]), o.map((c, k) => c + v[k]), o.map((c, k) => c + u[k] + v[k])].map(of);
      const parts = solid.sheets.filter((sheet) => reach(sheet).every(([s, y, z]) => Math.abs(s) < broad + close && y < over + close && y > -close && z > -0.0201 && z < LEAF.proud + close) && sheet.stuff !== "plate");
      expect(parts.filter(({ stuff }) => stuff === "wall")).toHaveLength(10);
      expect(parts.filter(({ stuff }) => stuff === "floor")).toHaveLength(1);
      expect(parts.filter(({ stuff }) => stuff === "gap")).toHaveLength(2);
      // From before the door, from the left, the right, above and below: what a straight look meets first is one of its pieces, seen from its front.
      for (const eye of [[-1.2, 1.6, 2], [1.4, 1.6, 1.1], [0.1, 0.4, 0.8], [0, 2.4, 1.5]])
        for (let i = 0; i < 40; i += 1)
          for (let j = 0; j < 60; j += 1) {
            const to = [(-0.98 + (1.96 * (i + 0.31)) / 40) * broad, ((j + 0.43) / 60) * (over - 0.002), 0];
            const way = to.map((c, k) => c - eye[k]);
            const met = parts
              .map((sheet) => {
                const [o, u, , ] = reach(sheet), v = reach(sheet)[2];
                const [a, b] = [u.map((c, k) => c - o[k]), v.map((c, k) => c - o[k])] as [[number, number, number], [number, number, number]];
                const n = cross(a, b), facing = dot(n, way as [number, number, number]);
                if (facing > -1e-12) return Infinity;
                const far = dot(n, o.map((c, k) => c - eye[k]) as [number, number, number]) / facing;
                const p = eye.map((c, k) => c + way[k] * far - o[k]) as [number, number, number];
                const [s, t] = [dot(p, a) / dot(a, a), dot(p, b) / dot(b, b)];
                return far > 0 && s > -1e-6 && s < 1 + 1e-6 && t > -1e-6 && t < 1 + 1e-6 ? far : Infinity;
              })
              .reduce((least, far) => Math.min(least, far), Infinity);
            expect(met).toBeLessThan(1.2);
          }
      // The hole in the wall lies behind the frame's face all round, and the skirting ends at the frame.
      const holed = solid.sheets.filter(({ stuff, cut }) => stuff === "wall" && cut?.kind === "hole" && Math.abs(of([0, 0, 0])[2]) >= 0).filter((sheet) => reach(sheet).every(([, , z]) => Math.abs(z) < close));
      expect(holed).toHaveLength(1);
      const [sheet] = holed;
      if (sheet.cut?.kind !== "hole") throw new Error("no hole");
      const { from, to } = sheet.cut;
      const corner = (s: number, t: number) => of(sheet.o.map((c, k) => c + sheet.u[k] * s + sheet.v[k] * t));
      for (const [s, y] of [corner(from[0], to[1]), corner(to[0], to[1])]) {
        expect(Math.abs(s)).toBeGreaterThan(LEAF.wide / 2 + 0.005);
        expect(Math.abs(s)).toBeLessThan(broad - 0.005);
        expect(y).toBeGreaterThan(LEAF.high + 0.005);
        expect(y).toBeLessThan(over - 0.005);
      }
      const boards = skirting(solid.sheets).map(reach).filter((points) => points.every(([, , z]) => z > -close && z < SKIRT.thick + close));
      const ends = boards.flatMap((points) => [Math.min(...points.map(([s]) => s)), Math.max(...points.map(([s]) => s))]).map(Math.abs);
      expect(ends.filter((s) => Math.abs(s - broad) < close)).toHaveLength(4);
      expect(Math.min(...ends)).toBeGreaterThan(broad - close);
      expect(SKIRT.thick).toBeLessThan(LEAF.proud);
    }
  });

  it("screws no socket or switch on quite straight, and none on the service door", () => {
    const { plan, solid } = room(6);
    const { wall, at } = leafOf(plan, "beside")!;
    const faces = solid.sheets.filter((sheet) => sheet.stuff === "plate" && [1, 2, 3].includes(Math.floor(sheet.at[0] / 10 + 0.5)));
    expect(faces.length).toBeGreaterThan(1);
    for (const { o, u, v } of faces) {
      const tilt = Math.abs(u[1]) / long(u);
      expect(tilt).toBeGreaterThan(0);
      expect(tilt).toBeLessThan(0.0095);
      expect(dot(u, v)).toBeCloseTo(0, 9);
      const middle = o.map((c, k) => c + (u[k] + v[k]) / 2);
      if (Math.abs((middle[0] - wall.ox) * wall.nx + (middle[2] - wall.oz) * wall.nz) < 0.1) expect(Math.abs((middle[0] - wall.ox) * wall.dx + (middle[2] - wall.oz) * wall.dz - at)).toBeGreaterThan(LEAF.wide / 2 + LEAF.frame + 0.05);
    }
  });

  it.each([[true, false], [false, true], [true, true]])("has a socket beside the last post of the entrance wall's glass (west %s, east %s)", (west, east) => {
    const hung = works(6), plan = planHanging(hung.map((work) => outerSize(work.width, work.height, FRAMES.black)), { rooms: 1, corners: { west, east } });
    const { sheets } = solidRoom(plan, hung, { frames: "black", passage: "none", plaques: "beside", bench: "leather" });
    const sockets = sheets.filter(({ stuff, at }) => stuff === "plate" && Math.round(at[0] / 10) === 1).map(({ o, u, v }) => o.map((c, k) => c + (u[k] + v[k]) / 2));
    const beside = plan.corners.flatMap(({ x, z, wide }) => sockets.filter(([a, , b]) => Math.abs(b - z) < 0.05 && Math.abs(Math.abs(a - x) - wide - 0.46) < 0.01));
    expect(beside).toHaveLength(1);
  });

  it("turns every lamp's lens to its work, and closes its head behind", () => {
    const { plan, solid } = room(12, "white", "slats");
    const lit = litRoom(solid);
    burning(solid).forEach((spot) => {
      const { x, y, z, nx, nz } = plan.placements[spot.work];
      const from: Triple = [x + 0.12 * nx, y, z + 0.12 * nz];
      const lens = spot.at.map((v, k) => v - spot.aim[k] * (HEAD.light - HEAD.lens)) as Triple;
      const way = (a: Triple, b: Triple) => unit(b.map((v, k) => v - a[k]) as Triple);
      const up = way(from, lens);
      expect(met(lit, from, up)?.piece.stuff).toBe("lens");
      // From behind there is only its closed back, and it is turned that way.
      const behind = lens.map((v, k) => v - spot.aim[k] * 0.13) as Triple;
      const back = met(lit, behind, spot.aim);
      expect(back?.piece.stuff).toBe("metal");
      expect(dot(back!.n, spot.aim)).toBeLessThan(-0.99);
    });
  });

  it.each(["black", "oak", "white", "canvas"] as const)("hangs a plaque under a work clear of the shadow its %s frame throws, and off the floor", (frames) => {
    for (const count of [6, 20]) {
      const { plan, solid } = room(count, frames, undefined, "below");
      for (const { at: [x, high, z], work } of burning(solid)) {
        const p = plan.placements[work];
        const [off, deep, low] = [(x - p.x) * p.nx + (z - p.z) * p.nz, STAND_OFF + FRAMES[frames].depth, p.y - p.h / 2];
        // How far under the work the light from the middle of its lamp comes past the frame's lower edge.
        const shade = (deep * (high - low)) / (off - deep);
        expect(shade).toBeGreaterThan(0.08);
        expect(PLAQUE.under).toBeGreaterThan(shade + 0.005);
        expect(solid.works[work].card[1] + CARD.high / 2).toBeCloseTo(-p.h / 2 - PLAQUE.under, 9);
      }
    }
    // The lowest a work can hang with its plaque under it still leaves the wall's foot free, a sold work's sticker reckoned in.
    for (const low of [HUNG_CLOSE.low, HANGING.minBottom]) expect(low - PLAQUE.under - CARD.high - STICKER.gap - STICKER.high).toBeGreaterThan(0.08);
  });

  it("lets a sheet lie free in its mount: the card at the back is seen all round it, and the mount's cut", () => {
    const { plan, hung, solid } = room(6, "white");
    const lit = litRoom(solid);
    plan.placements.forEach((p, i) => {
      const right: Triple = [Math.cos(p.yaw), 0, -Math.sin(p.yaw)];
      const before = (a: number, b: number) => met(lit, [p.x + 0.3 * p.nx + a * right[0], p.y + b, p.z + 0.3 * p.nz + a * right[2]], [-p.nx, 0, -p.nz])!;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const at = (over: number) => before(a * (hung[i].width / 2 + over), b * (hung[i].height / 2 + over));
        const [sheet, back, cut, face] = [at(-0.001), at(MOUNT.clear / 2), at(MOUNT.clear + MOUNT.card / 2), at(MOUNT.clear + MOUNT.card + 0.003)];
        expect([sheet, back, cut, face].map(({ piece }) => piece.stuff)).toEqual(["work", "mount", "mount", "mount"]);
        expect(back.far - sheet.far).toBeCloseTo(MOUNT.lifted, 9);
        expect(back.far - face.far).toBeCloseTo(MOUNT.card, 9);
        expect(Math.abs(dot(unit(cut.n), [p.nx, 0, p.nz]))).toBeCloseTo(Math.SQRT1_2, 6);
        // By where its pattern starts the shader knows the card at the back from the mount.
        expect([back, face].map(({ piece }) => piece.at[0] > BACKING / 2)).toEqual([true, false]);
      }
    });
  });

  it("tells the shader which lamp each part of a head is of", () => {
    const { solid } = room(12, "white", "slats");
    const parts = solid.sheets.filter((sheet) => sheet.stuff === "metal" && sheet.at[0] >= HEADS.from);
    expect(parts).toHaveLength(solid.spots.length * 34);
    for (const { o, u, v, at: [first] } of parts) {
      const { at: light, aim } = solid.spots[Math.floor((first - HEADS.from) / HEADS.each)];
      const off = [0, 1, 2].map((k) => o[k] + (u[k] + v[k]) / 2 - light[k] + aim[k] * HEAD.light) as Triple;
      expect(Math.abs(dot(off, aim))).toBeLessThan(0.07);
      expect(long(off)).toBeLessThan(0.08);
    }
  });

  it("lets the grain of every slat run its length", () => {
    const { solid } = room(12, "black", "slats");
    const slats = litRoom(solid).pieces.filter((piece) => piece.stuff === "slat");
    expect(slats.length).toBeGreaterThan(300);
    // The pattern's first way is along the grain (`photo-shaders.ts`): it has to be the slat's long way, and that of the broad boards at both ends.
    for (const { u, v, at } of slats) {
      expect(long(u)).toBeGreaterThan(10 * long(v));
      expect(at[2]).toBeCloseTo(long(u), 6);
    }
  });

  it("puts stretches together where they meet", () => {
    expect(joined([[0.5, 0.7], [-0.2, 0.1], [0.69, 1.4], [0.105, 0.2]])).toEqual([[0, 0.2], [0.5, 1]]);
  });
});

describe("the sheet of light", () => {
  it.each([1, 12, 20, 30])("gives every lit piece of a room with %i works samples of its own", (count) => {
    const lit = litRoom(room(count).solid);
    // Which plane each sample was given to first: only pieces of one wall, which share their seams, may meet on one.
    const owner = new Int32Array(lit.size * lit.size);
    const planes = new Map<string, number>();
    let used = 0;
    lit.pieces.forEach((piece) => {
      if (!piece.rect) return;
      const [x, y, w, h] = piece.rect;
      const n = facing(piece);
      const plane = `${piece.stuff} ${n.map((v) => v.toFixed(3)).join()} ${(dot(n, piece.o) + 0.000123).toFixed(3)}`;
      const own = planes.get(plane) ?? planes.size + 1;
      planes.set(plane, own);
      expect(Math.min(w, h)).toBeGreaterThanOrEqual(2);
      expect(Math.min(x, y)).toBeGreaterThanOrEqual(1);
      expect(Math.max(x + w, y + h)).toBeLessThan(lit.size);
      let clash = 0;
      for (let row = y; row < y + h; row += 1) {
        for (let i = row * lit.size + x; i < row * lit.size + x + w; i += 1) {
          if (owner[i] === 0) used += 1;
          else if (owner[i] !== own) clash += 1;
          owner[i] = own;
        }
      }
      expect(clash, plane).toBe(0);
    });
    // Most of the sheet is used once a room is well hung.
    if (count >= 20) expect(used / owner.length).toBeGreaterThan(0.6);
  });

  it("shares the samples on the seams of a wall", () => {
    const lit = litRoom(room(12).solid);
    const walls = lit.pieces.filter((piece) => piece.stuff === "wall" && piece.rect);
    const same = (p: Triple, q: Triple) => long([p[0] - q[0], p[1] - q[1], p[2] - q[2]]) < 1e-6;
    let seams = 0;
    for (const a of walls) {
      for (const b of walls) {
        // b begins where a ends, to a's right.
        if (a === b || !same(at(a, 1, 0), at(b, 0, 0)) || !same(at(a, 1, 1), at(b, 0, 1)) || dot(facing(a), facing(b)) < 0.99) continue;
        const [[ax, ay, aw, ah], [bx, by, , bh]] = [a.rect!, b.rect!];
        expect([bx, by, bh]).toEqual([ax + aw - 1, ay, ah]);
        seams += 1;
      }
    }
    expect(seams).toBeGreaterThan(10);
  });

  it("is read back as it was written", () => {
    const lit = litRoom(room(20, "oak", "slats").solid);
    const again = readRoom(JSON.parse(JSON.stringify(writeRoom(lit))));
    expect(again.pieces).toHaveLength(lit.pieces.length);
    expect(writeRoom(again)).toEqual(writeRoom(lit));
    lit.pieces.forEach((piece, i) => {
      expect(again.pieces[i].stuff).toBe(piece.stuff);
      expect(again.pieces[i].rect).toEqual(piece.rect);
      for (const side of [0, 1, 2]) expect(again.pieces[i].o[side]).toBeCloseTo(piece.o[side], 4);
    });
    expect(again.spots.some((lamp) => lamp.cut !== 0) && again.spots.some((lamp) => lamp.warm > 0)).toBe(true);
    // A room whose light was worked out before lamps had flaps has none, and not lamps that give no number at all.
    const old = writeRoom(lit);
    expect(readRoom({ ...old, spots: old.spots.map((row) => row.slice(0, 13)) }).spots.every((lamp) => lamp.cut === 0 && lamp.warm === 0)).toBe(true);
  });
});

describe("what lies that way", () => {
  it.each([[6, "canvas", "none"], [20, "black", "black"], [30, "white", "slats"]] as const)("finds the same piece as going through all of them, with %i works", (count, frames, passage) => {
    const { plan, solid } = room(count, frames, passage);
    const lit = litRoom(solid);
    const drawn = drawnPieces(lit, solid.works, plan.rooms), rays = raysOf(drawn);
    // The shader keeps this many boxes to come back to.
    expect(rays.deep).toBeLessThan(24);
    let seed = 11;
    const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 400; i += 1) {
      const from: Triple = [5 * chance() - 2.5, 0.3 + 2.6 * chance(), 5 * chance() - 2.5];
      const [up, round] = [2 * chance() - 1, 2 * Math.PI * chance()];
      const flat = Math.sqrt(1 - up * up);
      const way: Triple = [flat * Math.cos(round), up, flat * Math.sin(round)];
      const [slow, quick] = [met({ ...lit, pieces: drawn }, from, way), firstMet(rays, from, way)];
      expect(quick?.far ?? null).toBeCloseTo(slow?.far ?? 0, 3);
      if (slow && quick) expect(STUFFS[quick.info % 64]).toBe(slow.piece.stuff);
    }
  });
});

describe("the passage's slats from afar", () => {
  const NEXT = SLAT.wide + SLAT.gap;

  it("names where the light of each lies: its front and both flanks, on the left and on the right, and of the boards across the two mouths", () => {
    const { plan, solid } = room(12, "black", "slats");
    const lit = litRoom(solid);
    const far = farSlats(lit)!;
    const { x, h } = plan.passage!, outer = x / 2 - JAMB.out + JAMB.wide;
    expect([far.half, far.high]).toEqual([x / 2, expect.closeTo(h, 9)]);
    expect(far.values).toHaveLength(far.count * FAR_ROWS * 4);
    // How far along a slat the shader takes a place to be.
    const words = new Function("lies", "p", "uLining", `const clamp = (v, a, b) => Math.min(Math.max(v, a), b); return ${/float alongSlat\(.+?\{ return (clamp\(.+?);/.exec(PHOTO_FRAGMENT)![1]};`);
    const ways: Triple[] = [[1, 0, 0], [-1, 0, 0], [0, -1, 0]];
    for (let row = 0; row < 9; row += 1) {
      const lining = Math.floor(row / 3), across = lining === 2;
      const way: Triple = row % 3 === 0 ? ways[lining] : [0, 0, row % 3 === 1 ? -1 : 1];
      // The first and the last are the jambs, one board each, and are never drawn as slats seen from afar. Only they have a board across.
      for (const k of across ? [0, far.count - 1] : [1, 7, far.count - 2]) {
        const [s, t, ds, dt] = far.values.slice((row * far.count + k) * 4);
        for (const along of [0, 0.3, 1]) {
          // The place told for a slat that far along is on the piece of it that faces that way, just there.
          const place: Triple = across ? [(2 * along - 1) * outer, 0, 0] : [0, SLAT.clear + along * (h + SLOT.top - SLAT.clear), 0];
          expect(words(lining, { x: place[0], y: place[1] }, { y: far.half, z: far.high })).toBeCloseTo(along, 3);
          const piece = lit.pieces.find((one) => {
            if (one.stuff !== "slat" || dot(facing(one), way) < 0.99) return false;
            const [x0, y0, w, high] = lightPlace(one.rect!, lit.size);
            const [a, b] = [(s + ds * along - x0) / w, (t + dt * along - y0) / high];
            if (Math.min(a, b) < -1e-4 || Math.max(a, b) > 1 + 1e-4) return false;
            const on = at(one, a, b);
            if (across) return on[1] > h - 0.01 && Math.abs(on[0] - place[0]) < 1e-3 && on[2] < far.first + (far.count / 2) * NEXT === (k === 0);
            const beside = way[2] === 0 ? 0 : (way[2] * SLAT.wide) / 2;
            // Of a flank it is the light near its front, where one sees it past the next slat.
            const down = way[2] === 0 ? 0 : 0.2 * SLAT.deep;
            return Math.abs(on[2] - far.first - k * NEXT - beside) < 1e-4 && Math.abs(on[1] - place[1]) < 1e-3 && Math.abs(on[0] - (lining === 0 ? -1 : 1) * (x / 2 + down)) < 1e-4;
          });
          expect(piece, `row ${row}, slat ${k}, ${along} along`).toBeDefined();
        }
      }
    }
    expect(farSlats(litRoom(room(12).solid))).toBeNull();
  });

  it("numbers each slat alike from edge to edge, in a hall of any size: the tone it has of its own ends where it does", () => {
    for (const count of [12, 20, 31]) {
      const lit = litRoom(room(count, "black", "slats").solid);
      const far = farSlats(lit)!;
      const slats = lit.pieces.filter((one) => one.stuff === "slat").slice(0, PARTS * far.count);
      slats.forEach((one, i) => {
        // As the shader does: whatever lies past the first or the last belongs to it, for the jambs are broader.
        const numbers = [at(one, 0, 0), at(one, 1, 1)].map(([, , z]) => Math.min(far.count - 1, Math.max(0, Math.floor((z - far.first) / NEXT + 0.5))));
        expect(numbers).toEqual([Math.floor(i / PARTS), Math.floor(i / PARTS)]);
      });
    }
  });

  it("stands in one picture with all else that is told in numbers: a column for each lamp, under it one for each slat, and then the boxes and the pieces", () => {
    const { plan, solid } = room(30, "white", "slats"), lit = litRoom(solid);
    const [hung, far, rays] = [hungNumbers(solid.spots, solid.works), farSlats(lit)!, raysOf(drawnPieces(lit, solid.works, plan.rooms))];
    const values = numbersOf(hung, far, rays);
    expect(values).toHaveLength((BOX_ROW + rays.boxRows + rays.pieceRows) * RAY_WIDTH * 4);
    // As the shader looks for them: the dots of its own that a lamp, a slat, a box or a piece has.
    const dot = (x: number, y: number) => [...values.slice((y * RAY_WIDTH + x) * 4, (y * RAY_WIDTH + x + 1) * 4)], told = (from: Float32Array, k: number) => [...from.slice(4 * k, 4 * k + 4)];
    for (const i of [0, 7, 29]) for (const k of [0, 6, HUNG_DOTS - 1]) expect(dot(i, k)).toEqual(told(hung, i * HUNG_DOTS + k));
    for (const k of [0, 5, far.count - 1]) for (const row of [0, 8, FAR_ROWS - 1]) expect(dot(k, SLAT_ROW + row)).toEqual(told(far.values, row * far.count + k));
    for (const k of [0, 1, 700 * BOX_DOTS + 1]) expect(dot(k % RAY_WIDTH, BOX_ROW + Math.floor(k / RAY_WIDTH))).toEqual(told(rays.boxes, k));
    const across = Math.floor(RAY_WIDTH / PIECE_DOTS);
    for (const piece of [0, across, 1000]) expect(dot((piece % across) * PIECE_DOTS + 3, BOX_ROW + rays.boxRows + Math.floor(piece / across))).toEqual(told(rays.pieces, Math.floor(piece / across) * RAY_WIDTH + (piece % across) * PIECE_DOTS + 3));
    expect(PHOTO_FRAGMENT).toContain(`texelFetch(uPieces, ivec2(i % ${RAY_WIDTH}, ${BOX_ROW} + i / ${RAY_WIDTH}), 0)`);
    // A room without slats has their rows too, with nothing in them: so where the boxes begin is known before a program is made.
    expect(numbersOf(hung, null, rays).slice(BOX_ROW * RAY_WIDTH * 4)).toEqual(values.slice(BOX_ROW * RAY_WIDTH * 4));
  });
});
