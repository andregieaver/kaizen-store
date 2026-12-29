import { describe, expect, it } from "vitest";

import { asDrawn } from "./by-hand";
import { DOOR, DOOR_NEAR, LEFT } from "./glsl/door";
import { FLOOR } from "./glsl/floor";
import { PAINT } from "./glsl/paint";
import { SKIRTING } from "./glsl/skirt";
import { STRAIGHT } from "./glsl/straight";
import { benchesOf, FRAMES, HUNG_CLOSE, outerSize, planHanging, type FrameKey } from "./hanging";
import { facing, LIGHT_SIZE, litRoom, type Piece } from "./light-map";
import type { BenchKey, RoofKey, Triple } from "./options";
import { SUN_WAY } from "./photo-look";
import { OVER } from "./glsl/noted";
import { MIX_FRAGMENT } from "./photo-shaders";
import { firstMet } from "./rays-test-support";
import { PIECE_DOTS, RAY_WIDTH, raysOf } from "./rays";
import { beam, BENCH, BRIGHT, dot, HANDLE, HEADS, LEAF, leafOf, LEVER, long, OAK_BENCH, SKIRT, SLAT, solidRoom, STUFFS, type Solid, type SolidWork } from "./solid";
import { closesFor, doorNumbers, drawnPieces, HUNG_DOTS, hungNumbers, leafNumbers, LEAST, lensOf, LIVE, RINGS, ringsOf, roofNumbers, roundOf, shaded, shareOf, sizeTold, spotAt, squaresOf, standNumbers, widensFor, within, type View } from "./straight";

/**
 * What the browser reckons by itself (D1080): a spot's light and the sun's, straight. The shader does it for every dot, from what is made here:
 * no lamp may be missing where it is seen, and the sun has to come in where the roof is open and nowhere else.
 */

const SIZES: readonly [number, number][] = [[0.5, 0.75], [0.4, 0.6], [1.2, 0.8], [0.9, 0.9], [0.3, 0.4]];

function room(count: number, frames: FrameKey = "black", passage: "black" | "slats" | "painted" | "none" = count > 12 ? "black" : "none", roof: RoofKey = "large", bench: BenchKey = "leather") {
  const works: SolidWork[] = Array.from({ length: count }, (_, i) => ({ width: SIZES[i % 5][0], height: SIZES[i % 5][1], bare: false }));
  const plan = planHanging(works.map((work) => outerSize(work.width, work.height, FRAMES[frames])), { rooms: passage === "none" ? 1 : 2 });
  const solid = solidRoom(plan, works, { frames, passage, plaques: "beside", bench, roof });
  const lit = litRoom(solid);
  return { plan, solid, lit, drawn: drawnPieces(lit, solid.works, plan.rooms) };
}
/** The lamps over the works. After them come those that light a bare stretch of wall, and those that are switched off. */
const burning = ({ spots }: Pick<Solid, "spots">) => spots.filter(({ power, work }) => power > 0 && work >= 0);
const on = (p: Pick<Piece, "o" | "u" | "v">, s: number, t: number): Triple => [0, 1, 2].map((i) => p.o[i] + p.u[i] * s + p.v[i] * t) as Triple;
const listed = (packed: number) => [0, 1, 2].map((k) => ((packed >> (8 * k)) & 255) - 1).filter((i) => i >= 0);

describe("two pieces that meet without sharing their corners", () => {
  it("reach further over each other than a card can misplace them", () => {
    // The coarsest grid a card may count corners on has sixteen steps to a dot: each edge is off by half a step at most, both ways, and there are two of them.
    const off = 2 * Math.hypot(1 / 32, 1 / 32);
    // Of two walls in a corner one at least is seen at 45 degrees or more, and the hair with it.
    expect(OVER * Math.SQRT1_2).toBeGreaterThan(off);
  });
});

describe("the spots", () => {
  it.each([[6, "none"], [20, "black"], [30, "slats"]] as const)("give the middle of each of %i works the same light, and the work more than the wall high over it (%s)", (count, passage) => {
    const { solid } = room(count, "black", passage);
    solid.works.forEach((box, i) => {
      const out: Triple = [-box.x[2], 0, box.x[0]];
      const at = (x: number, y: number): Triple => [box.at[0] + box.x[0] * x, box.at[1] + y, box.at[2] + box.x[2] * x];
      // What all its own lamps give it together: one, or two where it is large.
      const light = (x: number, y: number) => solid.spots.reduce((sum, spot) => sum + (spot.work === i ? spotAt(spot, at(x, y), out) : 0), 0);
      const middle = light(0, 0);
      expect(middle).toBeGreaterThan(0.8);
      expect(middle).toBeLessThan(1.35);
      expect(light(0, 1.4)).toBeLessThan(0.6 * middle);
      expect(light(0, -box.half[1])).toBeGreaterThan(0.45 * middle);
      for (const side of [-1, 1]) expect(light(side * box.half[0], 0)).toBeGreaterThan(0.45 * middle);
      // Its light does not end beside the work: there is still some a metre off, as with a real lamp.
      for (const side of [-1, 1]) expect(light(side, 0)).toBeGreaterThan(0.02 * middle);
    });
  });

  it.each([[6, "canvas", "none"], [20, "black", "black"], [30, "white", "slats"]] as const)("are named on every piece they reach, with %i works in %s frames (%s)", (count, frames, passage) => {
    const { plan, solid, drawn } = room(count, frames, passage);
    let seed = 5;
    const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const live = drawn.filter((piece) => LIVE.includes(piece.stuff));
    expect(live.length).toBeGreaterThan(100);
    for (const piece of live) {
      const lamps = piece.near.slice(0, 3).flatMap(listed);
      const p = on(piece, chance(), chance());
      const n = facing(piece);
      const own = plan.rooms.find((one) => Math.abs(p[0] - one.cx) <= one.x / 2 + 0.01 && Math.abs(p[2] - one.cz) <= one.z / 2 + 0.01);
      if (!own) continue;
      solid.spots.forEach((spot, i) => {
        if (lamps.includes(i) || Math.abs(spot.at[2] - own.cz) > own.z / 2) return;
        // What is missing is not seen: a few times the least a lamp is asked after for, where a work gets 1.
        expect(spotAt(spot, p, n), `${piece.stuff} ${piece.work}, lamp ${i}`).toBeLessThan(6 * LEAST);
      });
    }
  });

  it("have every work that hangs over a place on the wall in its list", () => {
    const { solid, drawn } = room(30, "white", "slats");
    solid.works.forEach(({ at, x, half }, i) => {
      // Just under its frame, where its shadow is darkest.
      const under: Triple = [at[0], at[1] - half[1] - 0.03, at[2]];
      const piece = drawn.find((one) => {
        if (one.stuff !== "wall" || Math.abs(facing(one)[0] + x[2]) > 0.01) return false;
        const q = [0, 1, 2].map((k) => under[k] - one.o[k]);
        const [s, t] = [one.u, one.v].map((edge) => (q[0] * edge[0] + q[1] * edge[1] + q[2] * edge[2]) / long(edge) ** 2);
        const off = q.map((v, k) => v - one.u[k] * s - one.v[k] * t);
        return s >= 0 && s <= 1 && t >= 0 && t <= 1 && Math.hypot(...off) < 0.01;
      });
      expect(piece, `the wall under work ${i}`).toBeDefined();
      expect(listed(piece!.near[3])).toContain(i);
    });
  });

  it("throw no two alike, each with small faults of its own, and as much light on a work as an even beam", () => {
    const { solid } = room(30, "white", "slats");
    const lenses = solid.spots.map((spot, i) => lensOf(spot, i));
    const steps = Array.from({ length: 60 }, (_, k) => k / 20);
    const beams = steps.filter((r) => r <= 0.7);
    const apart = (a: (r: number) => number, b: (r: number) => number) => Math.max(...steps.map((r) => Math.abs(a(r) - b(r))));
    lenses.forEach((lens, i) => {
      const inside = beams.map((r) => ({ much: lens(r), weighs: r * beam(r, 0, 1) }));
      expect(inside.reduce((sum, { much, weighs }) => sum + much * weighs, 0) / inside.reduce((sum, { weighs }) => sum + weighs, 0)).toBeCloseTo(1, 1);
      // Its middle is the hottest place. From there the light only gets less, and nowhere so fast that a pool would look cut out; and once, where the tube ends it, a good deal faster than all about.
      const much = (r: number) => lens(r) * beam(r, 0, 1);
      expect(much(0)).toBeGreaterThan(much(0.4));
      for (let r = 0.6; r < 3.9; r += 0.1) {
        const left = much(r + 0.1) / much(r);
        expect(left, `lamp ${i} at ${r}`).toBeLessThan(1);
        expect(left, `lamp ${i} at ${r}`).toBeGreaterThan(0.6);
      }
      const falls = steps.filter((r) => r > 1.2 && r < 2.9).map((r) => lens(r + 0.05) / lens(r));
      expect(Math.min(...falls)).toBeLessThan(0.985);
      // What is astray is more than an even beam has out there, until the tube ends it.
      expect(Math.max(...steps.filter((r) => r > 1).map(lens))).toBeGreaterThan(1.03);
      expect(Math.max(...steps.map(lens))).toBeLessThan(1.8);
      lenses.slice(0, i).forEach((other) => expect(apart(lens, other)).toBeGreaterThan(0.012));
    });
  });

  it("are told to the shader ring by ring, each joined to the next", () => {
    const { solid } = room(6);
    const lens = lensOf(solid.spots[2], 2);
    const rings = ringsOf(lens);
    const at = ([a, b, c, d]: readonly number[], t: number) => ((a * t + b) * t + c) * t + d;
    expect(rings).toHaveLength(RINGS.all);
    rings.forEach((ring, k) => {
      if (k > 0) expect(at(rings[k - 1], 1)).toBeCloseTo(at(ring, 0), 6);
      if (k < RINGS.all - 2) expect(Math.abs(at(ring, 0.5) - lens((k + 0.5) / RINGS.each)), `ring ${k}`).toBeLessThan(0.03);
    });
    // Further out than the last of them nothing changes any more.
    expect(at(rings[RINGS.all - 1], 0)).toBeCloseTo(at(rings[RINGS.all - 1], 1), 6);
    const numbers = hungNumbers(solid.spots, solid.works);
    rings[5].forEach((v, k) => expect(numbers[(2 * HUNG_DOTS + 7 + 5) * 4 + k]).toBeCloseTo(v, 5));
  });

  it("light their work whole where a flap ends their light, and tell the shader where that is, how warm they are and where their second shadow comes from", () => {
    const { solid } = room(20);
    const numbers = hungNumbers(solid.spots, solid.works);
    let flaps = 0;
    burning(solid).forEach((spot, i) => {
      const [cut, warm, x, z] = numbers.slice((i * HUNG_DOTS + 7 + RINGS.all) * 4);
      expect(cut).toBeCloseTo(spot.cut, 5);
      expect(Math.abs(warm - spot.warm)).toBeLessThan(0.016);
      const box = solid.works[spot.work];
      // Along the rail: as far from the wall as the lamp itself.
      expect(Math.abs(dot([x, 0, z], box.x))).toBeGreaterThan(0.85);
      expect(Math.abs(dot([x, 0, z], box.x))).toBeLessThan(1.65);
      expect(dot([x, 0, z], [-box.x[2], 0, box.x[0]])).toBeCloseTo(0, 5);
      for (const side of [-1, 1]) {
        const to = [0, 1, 2].map((k) => box.at[k] + side * box.half[0] * box.x[k] - spot.at[k]) as Triple;
        // As the shader has it (spotsAt): a soft end from a little over half as far to half as far again.
        const over = Math.min(1, Math.max(0, ((spot.cut * dot(to, spot.side)) / dot(to, spot.aim) / spot.wide[0] - 0.55) / 0.95));
        expect(1 - 0.9 * over * over * (3 - 2 * over)).toBeGreaterThan(0.78);
      }
      if (spot.cut) flaps += 1;
    });
    expect(flaps).toBeGreaterThan(3);
  });

  it("have their hottest place a little beside the middle, facets on two of any five and a rim of another white, and still light their works as before", () => {
    const { solid } = room(20);
    const numbers = hungNumbers(solid.spots, solid.works);
    const own = burning(solid).map((spot, i) => {
      const [x, y, facets, rim] = numbers.slice((i * HUNG_DOTS + 8 + RINGS.all) * 4);
      return { off: Math.hypot(x, y), facets, rim, lens: lensOf(spot, i) };
    });
    for (const { off, lens } of own) {
      expect(off).toBeGreaterThan(0.13);
      expect(off).toBeLessThan(0.35);
      // What a work's middle gets, whose lamp points at it.
      expect(lens(off)).toBeGreaterThan(0.92);
      expect(lens(off)).toBeLessThan(1.3);
    }
    for (let k = 0; k + 5 <= own.length; k += 1) expect(own.slice(k, k + 5).filter(({ facets }) => facets > 0.05)).toHaveLength(2);
    const rims = own.map(({ rim }) => rim);
    expect(Math.min(...rims)).toBeLessThan(-0.05);
    expect(Math.max(...rims)).toBeGreaterThan(0.07);
  });

  it("are written down seven dots a work, and then their rings", () => {
    const { solid } = room(6);
    const numbers = hungNumbers(solid.spots, solid.works);
    // A lamp for each work first. The second ones of those that have two come after them all, then those before bare walls, and those that are switched off come last.
    const kinds = solid.spots.map(({ power, work }, i) => (i < 6 ? 0 : power > 0 ? (work < 0 ? 2 : 1) : 3));
    expect(kinds).toEqual([...kinds].sort());
    expect(new Set(kinds).size).toBe(4);
    expect(numbers).toHaveLength(solid.spots.length * HUNG_DOTS * 4);
    burning(solid).forEach((spot, i) => {
      const dot = (k: number) => Array.from(numbers.slice((i * HUNG_DOTS + k) * 4, (i * HUNG_DOTS + k) * 4 + 4));
      expect(dot(0)[3]).toBeCloseTo(spot.power, 4);
      expect(i < 6 ? spot.work : solid.works[spot.work].half[0] > 0.5 || solid.works[spot.work].free! > 1.5).toBe(i < 6 ? i : true);
      expect(dot(3)[3]).toBeCloseTo(i < 6 ? solid.works[i].half[0] : 0, 5);
      if (i < 6) expect(dot(5)[0]).toBeLessThan(dot(5)[1]);
      if (i < 6) [...solid.works[i].card, ...solid.works[i].cut].forEach((v, k) => expect(dot(6)[k]).toBeCloseTo(v, 6));
    });
  });

  it("say how far each picture came out from its wall with its frame, for the shader to take off the lip that shades it", () => {
    const { solid } = room(6);
    const drawn = solid.works.map(asDrawn), numbers = hungNumbers(solid.spots, drawn);
    drawn.forEach(({ moved }, i) => expect(numbers[(i * HUNG_DOTS + 4) * 4 + 3]).toBeCloseTo(moved!, 6));
    expect(new Set(drawn.map(({ moved }) => moved!.toFixed(6))).size).toBe(6);
    expect(STRAIGHT).toContain("float up = z.y - x.w - p.z;");
  });

  it("are followed by a row for each lit strip, with the way it runs and the way it faces", () => {
    const { solid, lit } = room(20, "black", "black");
    const strips = lit.pieces.filter((piece) => piece.stuff === "strip");
    // One along each edge of the passage's lining.
    expect(strips).toHaveLength(4);
    const numbers = hungNumbers(solid.spots, solid.works, strips);
    const lamps = solid.spots.length;
    expect(numbers).toHaveLength((lamps + 4) * HUNG_DOTS * 4);
    strips.forEach((strip, i) => {
      const dot = (k: number) => Array.from(numbers.slice(((lamps + i) * HUNG_DOTS + k) * 4, ((lamps + i) * HUNG_DOTS + k) * 4 + 4));
      const [middle, run, n] = [dot(0), dot(1).slice(0, 3) as Triple, dot(2).slice(0, 3) as Triple];
      on(strip, 0.5, 0.5).forEach((v, k) => expect(middle[k]).toBeCloseTo(v, 4));
      expect(middle[3]).toBeCloseTo(Math.min(long(strip.u), long(strip.v)), 5);
      expect(2 * long(run)).toBeCloseTo(Math.max(long(strip.u), long(strip.v)), 4);
      expect(long(n)).toBeCloseTo(1, 4);
      expect(run[0] * n[0] + run[1] * n[1] + run[2] * n[2]).toBeCloseTo(0, 4);
    });
  });

  it("tell the strips of a passage of black lacquer and what stands in their light from all the rest of the room", () => {
    const { plan, lit } = room(20, "black", "black");
    const { run, cells } = within(lit);
    const { south, north, x } = plan.passage!;
    expect(run[0]).toBeCloseTo((south + north) / 2, 4);
    expect(run[1]).toBeLessThan((south - north) / 2);
    expect(run[2]).toBeCloseTo(x / 2, 1);
    const told = new Set(cells.map(({ piece }) => piece));
    for (const piece of lit.pieces) {
      const z = on(piece, 0.5, 0.5)[2];
      expect(told.has(piece)).toBe(piece.rect !== null && z < south - 0.001 && z > north + 0.001);
    }
  });

  it("are none where there is no such passage", () => {
    for (const { lit } of [room(6), room(20, "black", "painted")]) expect(within(lit).cells).toHaveLength(0);
  });

  it("light all there is of a passage lined with slats, the jambs' inner sides with it, and the floors before its mouths", () => {
    const { plan, lit } = room(20, "black", "slats"), { run, cells } = within(lit), { south, north } = plan.passage!, between = (z: number) => z < south - 0.001 && z > north + 0.001;
    expect(run).toEqual([expect.closeTo((south + north) / 2, 6), expect.closeTo((south - north) / 2, 1), 0]);
    const own = new Set(cells.map(({ piece }) => piece));
    for (const piece of lit.pieces) if (piece.rect) expect(own.has(piece), `${piece.stuff} at ${piece.o}`).toBe(piece.stuff === "floor" || between(on(piece, 0.5, 0.5)[2]));
    // They are on the sheet of the lamps behind the frames, none of which is in there.
    expect(lit.strips.filter(({ group, at }) => group === "halo" && between(at[2]))).toHaveLength(2);
    expect(lit.strips.filter(({ group, at }) => group === "strips" && between(at[2]))).toHaveLength(0);
    // What the shader makes of it: all of it in there, less and less before the mouths, and nothing three metres off.
    const words = /else if \(uRun\.y > 0\.0\) much = \(uOwn \* washed\(vPlace\) - uWeight\) \* (smoothstep\(.+?\));/.exec(MIX_FRAGMENT)![1].replace("smoothstep", "step");
    const step = (a: number, b: number, v: number) => ((t) => t * t * (3 - 2 * t))(Math.min(1, Math.max(0, (v - a) / (b - a))));
    const much = (z: number) => new Function("step", "abs", "vPlace", "uRun", `return ${words};`)(step, Math.abs, { z }, { x: run[0], y: run[1] }) as number;
    expect([much(run[0]), much(south - 0.01), much(north + 0.01), much(south + 3.1)]).toEqual([1, 1, 1, 0]);
    expect(much(south + 0.05)).toBeGreaterThan(0.99);
    // No strip is quite as bright all along, nor as the other one: right under it by a seventh at most, at the foot by half of that, and nowhere is there an edge.
    const [, made, back] = /float washed\(vec3 p\) \{\s+float (off = .+?);\s+return (.+?);/.exec(MIX_FRAGMENT)!;
    const given = { max: Math.max, exp: Math.exp, abs: Math.abs, sin: Math.sin, sign: Math.sign, smoothstep: step, clamp: (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), uRun: { x: run[0] } };
    const washed = new Function(...Object.keys(given), "p", `const ${made};\nreturn ${back};`).bind(null, ...Object.values(given)) as (p: { x: number; y: number; z: number }) => number;
    const along = Array.from({ length: 60 }, (_, i) => north + ((i + 0.5) / 60) * (south - north));
    for (const x of [-1.1, -0.4, 0, 0.4, 1.1]) for (const [y, most] of [[2.6, 0.15], [1.3, 0.09], [0, 0.07]]) {
      for (const z of along) {
        expect(Math.abs(washed({ x, y, z }) - 1), `${x} ${y} ${z}`).toBeLessThan(most);
        expect(Math.abs(washed({ x, y, z: z + 0.02 }) - washed({ x, y, z }))).toBeLessThan(0.02);
        expect(Math.abs(washed({ x: x + 0.02, y, z }) - washed({ x, y, z }))).toBeLessThan(0.006);
      }
    }
  });

  it("lie among strips that are as bright as the picture holds, every one of them", () => {
    const { solid } = room(20, "black", "black");
    // Five watts a metre (STRIP_WATTS in trace.py).
    for (const strip of solid.strips) expect((5 * strip.power) / (Math.PI * strip.wide)).toBeGreaterThan(60);
  });
});

/** Whether it is one of the sides of a lamp's head, seen from without. */
const onHead = ({ stuff, at }: Piece) => stuff === "metal" && at[2] === 1 && at[1] < 0;

describe("the light round a lamp's head", () => {
  const { lit } = room(20);
  const sides = lit.pieces.filter(onHead);
  const { position, place } = roundOf(lit.pieces, LIGHT_SIZE);
  /** What the drawing makes of a sheet of light, on both edges of each side: `light` tells what the tracer found on one. */
  const drawn = (light: (lamp: number, k: number) => number) => {
    const found = new Map(sides.map(({ rect, at }) => [`${rect![0]} ${rect![1]}`, light(Math.floor((at[0] - HEADS.from) / HEADS.each), (at[0] - HEADS.from) % HEADS.each)]));
    const made = new Map([...found].map(([name, one]) => [name, [one, one]]));
    // Two triangles for each, and the first two corners lie on its foot, left and right: half a sample out from the first column of its samples, and from the last.
    for (let i = 0; i < position.length; i += 18) {
      const [from, to] = [0, 3].map((k) => Math.round(((position[i + k] + 1) / 2) * LIGHT_SIZE)), y = Math.round(((position[i + 1] + 1) / 2) * LIGHT_SIZE);
      const other = found.get(`${from + Math.round(place[i] * LIGHT_SIZE)} ${y + Math.round(place[i + 1] * LIGHT_SIZE)}`)!;
      const here = made.get(`${from} ${y}`)!;
      [0.5, to - from - 0.5].forEach((x, k) => (here[k] += other * (place[i + 2] + (x / (to - from)) * (place[i + 5] - place[i + 2]))));
    }
    return sides.map(({ rect, at }) => ({ lamp: Math.floor((at[0] - HEADS.from) / HEADS.each), k: (at[0] - HEADS.from) % HEADS.each, edges: made.get(`${rect![0]} ${rect![1]}`)! }));
  };

  it("is as it was found where every side has the same", () => {
    expect(sides.length % 16).toBe(0);
    for (const { lamp, edges } of drawn((lamp) => 1 + lamp)) for (const one of edges) expect(one).toBeCloseTo(1 + lamp, 4);
  });

  it("goes from side to side without a step, and none is lost", () => {
    // As a lamp by a wall has it, bright on one half, and with as much chance in it as the tracer leaves.
    const light = (lamp: number, k: number) => 1 + 0.4 * Math.cos((k * Math.PI) / 8) + 0.35 * Math.sin(12.9 * k + 78.2 * lamp);
    const made = drawn(light);
    for (let lamp = 0; lamp < sides.length / 16; lamp += 1) {
      const own = made.filter((one) => one.lamp === lamp).sort((a, b) => a.k - b.k);
      own.forEach(({ edges }, k) => {
        const next = own[(k + 1) % 16].edges;
        expect(Math.abs(edges[1] - next[0])).toBeLessThan(0.02);
        // From the bright half to the other it is a sixth from side to side, and it was found with steps of up to 0.44.
        expect(Math.abs(edges[0] - edges[1])).toBeLessThan(0.22);
      });
      const [all, was] = [own.reduce((sum, { edges }) => sum + (edges[0] + edges[1]) / 2, 0), own.reduce((sum, { k }) => sum + light(lamp, k), 0)];
      expect(all / was).toBeCloseTo(1, 4);
    }
  });
});

describe("the sun in the second room", () => {
  it.each(["black", "slats", "painted"] as const)("is less than it was traced with from the end of the passage on, and falls off along it (%s)", (passage) => {
    const { plan, lit } = room(20, "black", passage);
    const { run, cells } = shaded(lit.pieces, plan.rooms[0].h);
    const { south, north } = plan.passage!;
    expect(run[0]).toBeCloseTo(south, 2);
    expect(run[1]).toBeCloseTo(north, 2);
    expect(run[2]).toBe(1);
    const told = new Set(cells.map(({ piece }) => piece));
    for (const piece of lit.pieces) expect(told.has(piece)).toBe(piece.rect !== null && on(piece, 0.5, 0.5)[2] < south - 0.001);
  });

  it("is a matter of houses with a second room alone", () => {
    const { plan, lit } = room(6);
    expect(shaded(lit.pieces, plan.rooms[0].h)).toEqual({ run: [0, 0, 0], cells: [] });
  });
});

describe("what the sheet of light gets once more", () => {
  const { plan, lit } = room(20, "black", "slats");
  const kinds = [within(lit).cells, shaded(lit.pieces, plan.rooms[0].h).cells];

  it("comes to every sample of its pieces, and only once where two of them share a seam", () => {
    for (const cells of kinds) {
      const [asked, given] = [new Uint8Array(LIGHT_SIZE ** 2), new Uint8Array(LIGHT_SIZE ** 2)];
      const each = ([x, y, w, h]: readonly number[], what: (at: number) => void) => {
        for (let j = y; j < y + h; j += 1) for (let i = x; i < x + w; i += 1) what(j * LIGHT_SIZE + i);
      };
      for (const { piece, own } of cells) {
        each(piece.rect!, (at) => (asked[at] = 1));
        each(own, (at) => (given[at] += 1));
      }
      expect(given.every((times, at) => Math.min(1, times) === asked[at])).toBe(true);
      // Only at the two upper corners of a doorway two pieces have a sample to themselves.
      expect(given.filter((times) => times > 1).length).toBeLessThan(5);
    }
  });

  it("is told for each of them where in the room that is: the first and the last lie on a piece's edges", () => {
    for (const cells of kinds) {
      const { position, place } = squaresOf(cells, LIGHT_SIZE);
      expect([position.length, place.length]).toEqual([cells.length * 18, cells.length * 18]);
      cells.forEach(({ piece, own }, i) => {
        // The first corner of a square, the ones beside and over it, and the last: how far the place goes for each sample, along and up.
        const at = (k: number) => [0, 1].map((c) => ((position[(i * 6 + k) * 3 + c] + 1) / 2) * LIGHT_SIZE);
        const there = (k: number) => Array.from(place.slice((i * 6 + k) * 3, (i * 6 + k + 1) * 3));
        expect(at(0).map(Math.round)).toEqual([own[0], own[1]]);
        expect(at(5).map(Math.round)).toEqual([own[0] + own[2], own[1] + own[3]]);
        const told = (x: number, y: number) => there(0).map((c, k) => c + ((there(1)[k] - c) * (x - at(0)[0])) / own[2] + ((there(2)[k] - c) * (y - at(0)[1])) / own[3]);
        const [x, y, w, h] = piece.rect!;
        for (const [s, t] of [[0, 0], [1, 0], [0, 1], [1, 1]]) told(x + 0.5 + s * (w - 1), y + 0.5 + t * (h - 1)).forEach((c, k) => expect(Math.abs(c - on(piece, s, t)[k])).toBeLessThan(0.002));
      });
    }
  });
});

describe("a large work among many lamps", () => {
  it("is drawn in parts, each of which is told how large the whole of it is: its paint and its varnish go on from one to the next", () => {
    // A landscape between two blocks of small pictures, each with a lamp of its own.
    const places = [-2.4, -1.9, -1.4, 1.4, 1.9, 2.4].flatMap((s) => [1, 1.5, 2].map((y) => [s, y]));
    const works: SolidWork[] = [[1.93, 1.4], ...places.map(() => [0.45, 0.32])].map(([width, height]) => ({ width, height, bare: true }));
    const hung = works.map(({ width, height }, i) => ({ ...outerSize(width, height, FRAMES.canvas), pin: { room: 0, wall: "north" as const, s: i ? places[i - 1][0] : 0, y: i ? places[i - 1][1] : 1.6 } }));
    const plan = planHanging(hung, { ...HUNG_CLOSE, rooms: 1 });
    const solid = solidRoom(plan, works, { frames: "canvas", passage: "none", plaques: "beside" });
    const drawn = drawnPieces(litRoom(solid), solid.works, plan.rooms);
    const parts = works.map((_, i) => drawn.filter((piece) => piece.stuff === "work" && piece.work === i));
    expect(parts[0].length).toBeGreaterThan(1);
    parts.forEach((own, i) => {
      for (const part of own) sizeTold(part).forEach((side, k) => expect(side).toBeCloseTo([works[i].width, works[i].height][k], 3));
      expect(own.reduce((sum, { at }) => sum + at[2] * at[3], 0)).toBeCloseTo(1, 9);
    });
    // The side of a canvas is told how deep it is, which is never cut.
    for (const side of drawn.filter((piece) => piece.stuff === "side")) expect(Math.min(...sizeTold(side))).toBeCloseTo(solid.works[side.work].deep[1] - solid.works[side.work].deep[0], 3);
  });
});

describe("the pieces a ray is asked against", () => {
  it("are found again once they are sorted, by numbers that fit into what a picture at rest writes down of each dot (`glsl/noted.ts`)", () => {
    const { drawn } = room(40, "black", "slats");
    const { places, pieces } = raysOf(drawn);
    const across = Math.floor(RAY_WIDTH / PIECE_DOTS);
    expect([...places].sort((a, b) => a - b)).toEqual(drawn.map((_, i) => i));
    drawn.forEach((piece, i) => {
      const at = (Math.floor(places[i] / across) * RAY_WIDTH + (places[i] % across) * PIECE_DOTS) * 4;
      expect(Array.from(pieces.subarray(at, at + 3))).toEqual(piece.o.map(Math.fround));
    });
    expect(drawn.length).toBeLessThan(2 ** 14 - 1);
  });
});

describe("the sun", () => {
  /** How much of it the shader lets past the well and the bars at a place, its edges left sharp (`sunAt` in `photo-shaders.ts`). */
  const past = ({ roof, panes, rim, bars, high }: ReturnType<typeof roofNumbers>, p: Triple) =>
    roof.some(([cx, cz, a, b], i) => {
      const far = (high[0] - p[1]) / SUN_WAY[1];
      const [x, z] = [p[0] + SUN_WAY[0] * far - cx, p[2] + SUN_WAY[2] * far - cz];
      if (x < rim[0] - a || x > a - rim[1] || z < rim[2] - b || z > b - rim[3] || (x > bars[0] && x < bars[1])) return false;
      const bar = Math.floor((z + b - 0.5 * (bars[2] + bars[3])) / panes[i] + 0.5);
      const off = z + b - bar * panes[i];
      return !(bar > 0.5 && bar < (2 * b) / panes[i] - 0.5 && off > bars[2] && off < bars[3]);
    });

  it.each(["large", "narrow"] as const)("comes in where the roof is open and nowhere else, past the bars between its %s panes", (kind) => {
    const { plan, drawn } = room(20, "black", "black", kind);
    const rays = raysOf(drawn);
    const numbers = roofNumbers(plan.rooms, SUN_WAY, kind);
    let [seen, off, tried] = [0, 0, 0];
    for (const one of plan.rooms) {
      for (let i = 0; i < 1500; i += 1) {
        // Over the height of the works' lamps nothing but the roof itself is in the sun's way.
        const p: Triple = [one.cx + (((i * 0.754877) % 1) - 0.5) * 3, one.h - 0.02, one.cz + (((i * 0.569840) % 1) - 0.5) * 6];
        const met = firstMet(rays, p, SUN_WAY);
        const free = met !== null && STUFFS[met.info % 64] === "pane";
        // The lamp rail and what is on the ceiling stand in no opening.
        if (met && ["metal", "rubber", "ceiling", "pane"].indexOf(STUFFS[met.info % 64]) < 0) continue;
        tried += 1;
        if (free) seen += 1;
        if (free !== past(numbers, p)) off += 1;
      }
    }
    expect(seen).toBeGreaterThan(300);
    // The two may only differ on the very edges, where one counts a millimetre of rubber that the other does not.
    expect(off / tried).toBeLessThan(0.012);
  });

  /** What a dull surface's look for the sun finds of it at a place: the bars are left out there, and only take their share (`sunAlong` in `glsl/paint.ts`). */
  const looked = ({ roof, panes, rim, bars, high }: ReturnType<typeof roofNumbers>, i: number, p: Triple) => {
    const far = (high[0] - p[1]) / SUN_WAY[1];
    const [cx, cz, a, b] = roof[i];
    const [x, z] = [p[0] + SUN_WAY[0] * far - cx, p[2] + SUN_WAY[2] * far - cz];
    const inside = x >= rim[0] - a && x <= a - rim[1] && z >= rim[2] - b && z <= b - rim[3];
    return inside ? (1 - (bars[1] - bars[0]) / (2 * a)) * (1 - (bars[3] - bars[2]) / panes[i]) : 0;
  };

  it("loses nothing where a dull surface blurs its patches: a look that leaves the bars out brings as much as all that comes past them", () => {
    const { plan } = room(20);
    const numbers = roofNumbers(plan.rooms, SUN_WAY);
    plan.rooms.forEach((_, i) => {
      // Its own opening alone: the other room's lies where nothing falls through it.
      const alone: typeof numbers = { ...numbers, roof: [numbers.roof[i], [1000, 1000, 0, 0]] };
      let [sharp, soft] = [0, 0];
      // Over a stretch of floor so wide that all of the patch lies on it, walls or not.
      for (let k = 0; k < 60000; k += 1) {
        const p: Triple = [plan.rooms[i].cx + (((k * 0.754877) % 1) - 0.5) * 16, 0, plan.rooms[i].cz + (((k * 0.56984) % 1) - 0.5) * 16];
        sharp += past(alone, p) ? 1 : 0;
        soft += looked(numbers, i, p);
      }
      expect(sharp).toBeGreaterThan(500);
      expect(Math.abs(soft / sharp - 1), `in room ${i}`).toBeLessThan(0.02);
    });
  });

  it("is found by ways reckoned through the bare rooms where real rays find it, and as much of it: so oak and dark paint mirror it", () => {
    const { plan, lit, drawn } = room(20, "black", "slats");
    const rays = raysOf(drawn);
    const numbers = roofNumbers(plan.rooms, SUN_WAY);
    const [half, top, south, north] = doorNumbers(plan.passage);
    // As `sunAlong` in `glsl/paint.ts` has it, but for the colour of what is found: where a way ends, and how much sun lies there.
    const along = (from: Triple, d: Triple): { at: Triple; sun: number } | null => {
      let p = from;
      let i = p[2] < 0.5 * (south + north) ? 1 : 0;
      if (p[2] < south && p[2] > north) {
        i = d[2] > 0 ? 0 : 1;
        const t = ((i === 0 ? south : north) - p[2]) / d[2];
        p = [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t];
        if (Math.abs(p[0]) > half || p[1] < 0 || p[1] > top) return null;
      }
      const w = numbers.walls[i];
      const t = [((d[0] > 0 ? w[1] : w[0]) - p[0]) / d[0], ((d[1] > 0 ? numbers.high[1] : 0) - p[1]) / d[1], ((d[2] > 0 ? w[3] : w[2]) - p[2]) / d[2]];
      const far = Math.min(...t);
      const k = t.indexOf(far);
      const at: Triple = [p[0] + d[0] * far, p[1] + d[1] * far, p[2] + d[2] * far];
      if (k !== 1 && Math.abs(at[0]) < half && at[1] < top && Math.abs(at[2] - (i === 0 ? south : north)) < 0.002) return null;
      const facing = Math.max(-Math.sign(d[k]) * SUN_WAY[k], 0);
      const [cx, cz, a, b] = numbers.roof[i];
      const up = (numbers.high[0] - at[1]) / SUN_WAY[1];
      const [x, z] = [at[0] + SUN_WAY[0] * up - cx, at[2] + SUN_WAY[2] * up - cz];
      const open = x > numbers.rim[0] - a && x < a - numbers.rim[1] && z > numbers.rim[2] - b && z < b - numbers.rim[3];
      const { bars, panes } = numbers;
      return { at, sun: open ? facing * (1 - (bars[1] - bars[0]) / (2 * a)) * (1 - (bars[3] - bars[2]) / panes[i]) : 0 };
    };
    const high = Math.min(...lit.pieces.filter((one) => one.stuff === "slat").map((one) => Math.max(...[0, 1].flatMap((s) => [0, 1].map((t) => on(one, s, t)[1])))).filter((y) => y > top - 0.1));
    let [real, reckoned, off, same] = [0, 0, 0, 0];
    for (let i = 0; i < 6000; i += 1) {
      const turn = 2 * Math.PI * ((i * 0.754877) % 1);
      const down = 0.05 + 0.6 * ((i * 0.56984) % 1);
      const from: Triple = [half * 1.6 * (((i * 0.381966) % 1) - 0.5), high - 0.03, south + (north - south) * (0.1 + 0.8 * ((i * 0.618034) % 1))];
      const way: Triple = [Math.sin(turn) * Math.sqrt(1 - down * down), -down, Math.cos(turn) * Math.sqrt(1 - down * down)];
      const met = firstMet(rays, from, way);
      const got = along(from, way);
      // What stands or hangs in the rooms is in nobody's way here, and the passage's own sides are not asked for.
      if (!met || !got || !["wall", "floor"].includes(STUFFS[met.info % 64])) continue;
      const at: Triple = [from[0] + way[0] * met.far, from[1] + way[1] * met.far, from[2] + way[2] * met.far];
      if (Math.hypot(at[0] - got.at[0], at[1] - got.at[1], at[2] - got.at[2]) > 0.03) off += 1;
      else same += 1;
      const k = Math.abs(at[1]) < 0.002 ? 1 : Math.abs(at[0] - got.at[0]) < 0.002 && Math.abs(Math.abs(at[0]) - plan.rooms[0].x / 2) < 0.01 ? 0 : 2;
      real += past(numbers, at) ? Math.max(-Math.sign(way[k]) * SUN_WAY[k], 0) : 0;
      reckoned += got.sun;
    }
    expect(same).toBeGreaterThan(1500);
    expect(off / same).toBeLessThan(0.01);
    expect(real).toBeGreaterThan(50);
    expect(Math.abs(reckoned / real - 1)).toBeLessThan(0.05);
  });
});

describe("the paint", () => {
  it("is told where the walls stand that the light was traced for: it fills the corners where two of them meet", () => {
    for (const count of [6, 20]) {
      const { plan, drawn } = room(count);
      const { walls } = roofNumbers(plan.rooms, SUN_WAY);
      plan.rooms.forEach((one, i) => {
        const plaster = drawn.filter((piece) => piece.stuff === "wall" && Math.abs(piece.o[2] - one.cz) < one.z / 2 + 1e-6);
        const [left, right, far, near] = walls[i];
        // Each of the four has a wall on it that faces the middle of the room.
        for (const [axis, at, way] of [[0, left, 1], [0, right, -1], [2, far, 1], [2, near, -1]] as const) {
          const there = plaster.filter((piece) => Math.abs(facing(piece)[axis] - way) < 1e-6 && Math.abs(piece.o[axis] - at) < 1e-6);
          expect(there.length, `the wall at ${at} of room ${i} with ${count} works`).toBeGreaterThan(0);
        }
      });
      // A room that is not there has no walls, or its paint would be looked for in the first one.
      if (plan.rooms.length === 1) expect(walls[1]).toEqual([0, 0, 0, 0]);
    }
  });

  it("is told where the plaster ends at the opening between the rooms: its edges are worn there and nowhere else", () => {
    const { plan, drawn } = room(20);
    const [half, high, south, north] = doorNumbers(plan.passage);
    const inside = drawn.filter((piece) => piece.stuff === "wall" && piece.o[2] < south - 0.001 && piece.o[2] > north + 0.001);
    expect(inside.length).toBeGreaterThan(0);
    for (const piece of inside) {
      const n = facing(piece);
      if (Math.abs(n[0]) > 0.5) expect(Math.abs(piece.o[0])).toBeCloseTo(half, 6);
      if (n[1] < -0.5) expect(piece.o[1]).toBeCloseTo(high, 6);
    }
    expect(doorNumbers(room(6).plan.passage)).toEqual([0, 0, 0, 0]);
  });

  it("knows where the benches stand on the floor: every leg stands where the shade about it is reckoned from, and nothing else does", () => {
    for (const count of [6, 20]) {
      const { plan, lit } = room(count);
      const stands = standNumbers(benchesOf(plan));
      expect(stands).toHaveLength(4);
      // As `onBench` and `standing` in `glsl/wood.ts` have it: how far a place on the floor is from the nearest leg.
      const off = (x: number, z: number) =>
        Math.min(...stands.map(([cx, cz, a, b]) => {
          const [dx, dz, tx, tz] = [x - cx, z - cz, a / BENCH.legs[1], b / BENCH.legs[1]];
          return Math.hypot(Math.abs(dx * tz - dz * tx) - BENCH.legs[0], Math.abs(dx * tx + dz * tz) - BENCH.legs[1]) - BENCH.leg;
        }));
      const low = lit.pieces.filter((p) => p.stuff === "steel" && p.at[0] === BRIGHT && Math.min(...[0, 1].flatMap((s) => [0, 1].map((t) => p.o[1] + s * p.u[1] + t * p.v[1]))) < 0.001);
      expect(low).toHaveLength(16 * benchesOf(plan).length);
      // The ends of each side of the box that stands for a leg: hardly further off than the round one reaches.
      for (const p of low) for (const s of [0, 1]) for (const t of [0, 1]) expect(off(p.o[0] + s * p.u[0] + t * p.v[0], p.o[2] + s * p.u[2] + t * p.v[2])).toBeLessThan(0.003);
      for (const { x, z } of benchesOf(plan)) expect(off(x, z)).toBeGreaterThan(0.5);
      // Of oak it stands on two slabs, each a rectangle that `standing` has the size of.
      const { half: [a], thick, stand, under } = OAK_BENCH;
      const slabs = room(count, "black", undefined, "large", "oak").lit.pieces.filter((p) => p.stuff === "seat" && Math.min(p.o[1], p.o[1] + p.u[1], p.o[1] + p.v[1]) < 0.001);
      expect(slabs).toHaveLength(8 * benchesOf(plan).length);
      for (const p of slabs) for (const s of [0, 1]) for (const t of [0, 1]) {
        const at = [p.o[0] + s * p.u[0] + t * p.v[0], p.o[2] + s * p.u[2] + t * p.v[2]];
        const [across, along] = stands.map(([cx, cz, i, k]) => {
          const [dx, dz, tx, tz] = [at[0] - cx, at[1] - cz, i / BENCH.legs[1], k / BENCH.legs[1]];
          return [Math.abs(dx * tz - dz * tx), Math.abs(dx * tx + dz * tz)];
        }).sort((one, other) => Math.hypot(...one) - Math.hypot(...other))[0];
        expect(across).toBeCloseTo(a - under, 6);
        expect(Math.abs(along - stand)).toBeCloseTo(thick / 2, 6);
      }
    }
  });
});

describe("the service door", () => {
  it("is drawn on its wall where its lever is, and nowhere in a room that has none", () => {
    const { plan, lit } = room(6);
    const [x, z, dx, dz] = leafNumbers(leafOf(plan, "beside"));
    const lever = lit.pieces.filter(({ stuff, at }) => stuff === "plate" && Math.round(at[0] / 10) === LEVER);
    expect(lever).toHaveLength(123);
    expect(Math.hypot(dx, dz)).toBeCloseTo(1, 6);
    for (const piece of lever) {
      const [px, py, pz] = on(piece, 0.5, 0.5);
      // As `atDoor` in `glsl/door.ts` has it: from the leaf's middle towards the lever, which stands out of the wall.
      const along = (px - x) * dx + (pz - z) * dz;
      expect(along).toBeGreaterThan(LEAF.wide / 4);
      expect(along).toBeLessThan(LEAF.wide / 2);
      expect(Math.abs((px - x) * dz - (pz - z) * dx)).toBeLessThan(0.06);
      expect(Math.abs(py - LEAF.lever)).toBeLessThan(0.12);
    }
    const [one] = plan.rooms;
    expect(Math.min(Math.abs(Math.abs(x - one.cx) - one.x / 2), Math.abs(Math.abs(z - one.cz) - one.z / 2))).toBeLessThan(1e-6);
    expect(Math.hypot(...leafNumbers(null).slice(0, 2))).toBeGreaterThan(1000);
  });

  // The shader's own words, run here: what is left of a wall's colour where a ray meets it, and how far off the skirting a place on the floor is.
  const told = (plan: ReturnType<typeof room>["plan"], FREE = true, slats = false, uRest = 1) => {
    const part = (text: string, name: string) => new RegExp(`\\w+ ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n?\\}(?=\\n)`).exec(text)![0];
    const words = [part(DOOR, "atDoor"), part(DOOR_NEAR, "line"), part(SKIRTING, "wallMet"), part(FLOOR, "toWall")].join("\n").replace(/#ifdef SLATS\n([\s\S]*?)#endif\n/g, slats ? "$1" : "").replace(/#ifdef GARDEN\n([\s\S]*?)#endif\n/g, "$1")
      .replace(/^(?:float|void) (\w+)\(([^)]*)\)/gm, (_, name, given) => `function ${name}(${given.replace(/(?:inout |out )?\w+ (\w+)/g, "$1")})`)
      // What a function gives back by way of its own arguments is a thing with an x and a y.
      .replace("at = vec2(dot(off, uLeaf.zw), p.y);", "at.x = off.x * uLeaf.z + off.y * uLeaf.w; at.y = p.y;").replace("p.xz - uLeaf.xy", "vec2(p.x - uLeaf.x, p.z - uLeaf.y)")
      .replace(/vec2 on;/g, "const on = {};").replace(/vec3 edge_;/, "let edge_;").replace(/\b(?:float|bool|vec2|vec4) (?=\w+ =)/g, "let ");
    const [x0, z0, dx, dz] = leafNumbers(leafOf(plan, "beside"));
    const smoothstep = (a: number, b: number, x: number) => ((t) => t * t * (3 - 2 * t))(Math.min(1, Math.max(0, (x - a) / (b - a))));
    const given = {
      uLeaf: { x: x0, y: z0, z: dx, w: dz }, uWalls: [0, 1].map((i) => (([x, y, z, w]) => ({ x, y, z, w }))(plan.rooms[i] ? [plan.rooms[i].cx - plan.rooms[i].x / 2, plan.rooms[i].cx + plan.rooms[i].x / 2, plan.rooms[i].cz - plan.rooms[i].z / 2, plan.rooms[i].cz + plan.rooms[i].z / 2] : [0, 0, 0, 0])),
      FREE, uRest, SKIRT_HIGH: SKIRT.high, min: Math.min, max: Math.max, abs: Math.abs, length: ({ x, y }: { x: number; y: number }) => Math.hypot(x, y), smoothstep, vec2: (x: number, y: number) => ({ x, y }), vec3: (x: number, y: number, z: number) => ({ x, y, z }),
    };
    return new Function(...Object.keys(given), `${words}\nreturn { wallMet, toWall };`)(...Object.values(given)) as { wallMet: (s: { tone: number }, p: { x: number; y: number; z: number }, wide: number) => void; toWall: (q: { x: number; y: number }) => number };
  };

  it("stands in a floor that mirrors as its pieces lie, and so does the skirting", () => {
    const { plan, lit } = room(6), { wallMet } = told(plan), leaf = leafOf(plan, "beside")!, { wall, at } = leaf;
    // From the leaf's middle along the wall, over the floor and out of the wall: what is left of the wall's colour there, for a look a millimetre wide.
    const place = (along: number, y: number, out: number) => ({ x: wall.ox + (at + along) * wall.dx + out * wall.nx, y, z: wall.oz + (at + along) * wall.dz + out * wall.nz });
    const left = (along: number, y: number, out: number, wide = 0.001) => ((s) => (wallMet(s, place(along, y, out), wide), s.tone))({ tone: 1 });
    const [half, broad] = [LEAF.wide / 2, LEAF.wide / 2 + LEAF.frame];
    // The places are the pieces' own: a leaf that hangs a little behind the wall, a frame before it, and the board.
    const lies = (along: number, y: number, out: number) => lit.pieces.some(({ stuff, o, u, v }) => stuff === "wall" && (([px, py, pz]) => {
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], off = [px - o[0], py - o[1], pz - o[2]], over = (a: Triple) => dot(off as Triple, a) / dot(a, a);
      return Math.abs(dot(off as Triple, n as Triple)) / Math.hypot(...n) < 1e-6 && [u, v].every((a) => over(a) > -1e-6 && over(a) < 1 + 1e-6);
    })(Object.values(place(along, y, out))));
    for (const side of [-1, 1]) {
      expect([lies(side * (half - 0.001), 1, -LEAF.back), lies(side * (half + 0.03), 1, LEAF.proud), lies(side * (broad + 0.05), SKIRT.high / 2, SKIRT.thick), lies(side * (broad + 0.05), 1, 0)]).toEqual([true, true, true, true]);
      expect(left(side * (half - 0.001), 1, -LEAF.back)).toBeLessThan(0.1);
      expect(left(side * (half - 0.1), 1, -LEAF.back)).toBeCloseTo(0.96, 9);
      // The side of the frame towards the leaf lies right on the leaf's edge, give or take what a graphics card loses: it is paint, and no broad black strip.
      for (const lost of [-2e-5, 0, 2e-5]) expect(left(side * (half + lost), 1, LEAF.proud / 2)).toBeCloseTo(0.96, 9);
      expect(left(side * (half + 0.03), 1, LEAF.proud)).toBeCloseTo(0.96, 9);
      expect(left(side * (broad - 0.001), 1, LEAF.proud)).toBeCloseTo(0.96 * 0.7, 9);
      expect(left(side * (broad + 0.05), 0.001, SKIRT.thick)).toBeLessThan(0.25);
      expect(left(side * (broad + 0.05), SKIRT.high / 2, SKIRT.thick)).toBeCloseTo(0.96, 9);
      expect(left(side * (broad + 0.05), SKIRT.high - 0.001, SKIRT.thick)).toBeGreaterThan(1.2);
      expect([left(side * (broad + 0.05), SKIRT.high + 0.002, 0), left(side * (broad + 0.05), 1, 0)]).toEqual([1, 1]);
    }
    expect(left(0, LEAF.high - 0.001, -LEAF.back)).toBeLessThan(0.1);
    // Seen from across the room a dot holds more than the seal: it takes its share of that and is neither all of it nor nothing, or a walk would show a row of dashes.
    expect(left(half - 0.001, 1, -LEAF.back, 0.012)).toBeGreaterThan(0.3);
    expect(left(half - 0.001, 1, -LEAF.back, 0.012)).toBeLessThan(0.8);
    // At rest the dark under the leaf is met by some of the looks. On the move no ray stops there, and the leaf has a line at its foot instead, which is a share of a dot from across the room.
    const foot = (uRest: number, over: number, wide = 0.001) => ((s) => (told(plan, true, false, uRest).wallMet(s, place(0, LEAF.air + over, -LEAF.back), wide), s.tone))({ tone: 1 });
    expect([foot(1, 0.001), foot(0, 0.1)].map((one) => +one.toFixed(6))).toEqual([0.96, 0.96]);
    expect(foot(0, 0.001)).toBeLessThan(0.1);
    expect(foot(0, 0.001, 0.02)).toBeGreaterThan(0.3);
    expect(foot(0, 0.001, 0.02)).toBeLessThan(0.9);
  });

  it("has its handle's shadow where the handle is: under the bar, and from there back to the leaf along its neck and its bent end", () => {
    const { plan, lit } = room(6), [x, z, dx, dz] = leafNumbers(leafOf(plan, "beside")), { wall } = leafOf(plan, "beside")!;
    type Way = { x: number; y: number; z?: number };
    const pairs = /\b(on|slant|to|far|bar|leg)\b(?!\.)/g;
    // The shader's own words, run here: a pair of numbers is reckoned as two, each by itself.
    const parted = (text: string) => {
      const parts = [""];
      let deep = 0;
      for (const c of text) {
        deep += c === "(" ? 1 : c === ")" ? -1 : 0;
        if (c === "," && deep === 0) parts.push("");
        else parts[parts.length - 1] += c;
      }
      return parts;
    };
    const inner = (text: string, at: number) => {
      let [end, deep] = [at, 1];
      for (; deep > 0; end += 1) deep += text[end] === "(" ? 1 : text[end] === ")" ? -1 : 0;
      return text.slice(at, end - 1);
    };
    const number = (text: string, k: 0 | 1): string => {
      const at = text.indexOf("vec2(");
      if (at < 0) return text.replace(pairs, `$1.${"xy"[k]}`);
      const held = inner(text, at + 5);
      return `${number(text.slice(0, at), k)}(${parted(held)[k]})${number(text.slice(at + 6 + held.length), k)}`;
    };
    const lengths = (text: string): string => {
      const at = text.indexOf("length(");
      if (at < 0) return text;
      const held = inner(text, at + 7);
      return `${text.slice(0, at)}hypot(${number(held, 0)}, ${number(held, 1)})${lengths(text.slice(at + 8 + held.length))}`;
    };
    const body = DOOR.split("#else")[1].split("float pastDoor")[1].split("\n").slice(1, -3).filter((row) => !/^\s*(\/\/|vec2 on;)/.test(row)).join("\n")
      .replace(/^\s*vec2 (.+);$/gm, (_, all: string) => parted(all).map((one) => one.split(/ = ([^]*)/)).map(([name, what]) => `const ${name.trim()} = { x: ${number(what, 0)}, y: ${number(what, 1)} };`).join("\n"))
      .replace(/^\s*float (.+);$/gm, (_, all: string) => parted(all).map((one) => `const ${lengths(one.trim())};`).join("\n"));
    const given = {
      uLeaf: { zw: { x: dx, y: dz } }, sign: Math.sign, inversesqrt: (v: number) => 1 / Math.sqrt(v), abs: Math.abs, min: Math.min, max: Math.max, hypot: Math.hypot, dot: (a: Way, b: Way) => a.x * b.x + a.y * b.y + (a.z ?? 0) * (b.z ?? 0),
      clamp: (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), smoothstep: (a: number, b: number, v: number) => ((t) => t * t * (3 - 2 * t))(Math.min(1, Math.max(0, (v - a) / (b - a)))),
      atDoor: (p: { along: number; y: number }, out: { x: number; y: number }) => ((out.x = p.along), (out.y = p.y), LEAF.back),
    };
    const past = new Function(...Object.keys(given), "p", "n", "d", "wide", `const on = {};\n${body}`).bind(null, ...Object.values(given)) as (p: object, n: object, d: object, wide: number) => number;
    // What stands in the way is told by the pieces themselves: the handle's strips, but for its two plates.
    const strips = lit.pieces.filter(({ stuff, at }) => stuff === "plate" && Math.round(at[0] / 10) === LEVER && at[1] === 1);
    expect(strips.length).toBeGreaterThan(80);
    const hits = (from: Triple, way: Triple) => strips.some(({ o, u, v }) => {
      const n: Triple = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], t = dot([o[0] - from[0], o[1] - from[1], o[2] - from[2]], n) / dot(way, n), at = [0, 1, 2].map((i) => from[i] + way[i] * t - o[i]) as Triple;
      return t > 0 && [u, v].every((edge) => dot(at, edge) >= 0 && dot(at, edge) <= dot(edge, edge));
    });
    const whole = ([a, b, c]: Triple) => ({ x: a, y: b, z: c, xz: { x: a, y: c } });
    let [dark, lit_, bright, shaded] = [0, 0, 0, 0];
    for (const [aside, up, out] of [[0.2, 1.6, 1], [-0.7, 1.1, 1], [0, 0.5, 1]]) {
      const d: Triple = [aside * dx + out * wall.nx, up, aside * dz + out * wall.nz];
      for (let along = 0.2; along < 0.44; along += 0.004)
        for (let y = LEAF.lever - 0.12; y < LEAF.lever + 0.03; y += 0.004) {
          const at = (a: number, b: number): Triple => [x + (along + a) * dx - LEAF.back * wall.nx, y + b, z + (along + a) * dz - LEAF.back * wall.nz];
          // Nobody sees the leaf under the plate the handle turns in. And only where all the light round a place agrees: at the shadow's soft edge both may be right.
          if (Math.hypot(along - LEAF.wide / 2 + LEAF.in, y - LEAF.lever) < HANDLE.plate) continue;
          const round = [[0, 0], [0.006, 0], [-0.006, 0], [0, 0.006], [0, -0.006]].map(([a, b]) => hits(at(a, b), d));
          if (new Set(round).size > 1) continue;
          const left = past({ along, y }, whole([wall.nx, 0, wall.nz]), whole(d), 0.001);
          if (round[0]) [dark, lit_] = [dark + 1, lit_ + Number(left > 0.45)];
          else [bright, shaded] = [bright + 1, shaded + Number(left < 0.85)];
        }
    }
    // The shader's bar has no round bends, so that a few places beside those are shaded for nothing.
    expect(dark).toBeGreaterThan(400);
    expect(bright).toBeGreaterThan(4000);
    expect(lit_ / dark).toBeLessThan(0.02);
    expect(shaded / bright).toBeLessThan(0.01);
  });

  it("shows low on its leaf that it is used, the same way in every room: one broad faint mark and a few small ones, no two alike and none at even distances", () => {
    const marks = LEFT.map(([x, y, half, dx, dy, much]) => ({ x: x + dx / 2, y: y + dy / 2, half, long: Math.hypot(dx, dy), much, ends: [[x, y], [x + dx, y + dy]] }));
    for (const { ends, half } of marks) for (const [x, y] of ends) expect([Math.abs(x) + half < LEAF.wide / 2, y - half > LEAF.air, y < 0.7]).toEqual([true, true, true]);
    const [broad, ...small] = [...marks].sort((a, b) => b.long - a.long);
    expect([broad.long > 0.3, broad.much < 0.2]).toEqual([true, true]);
    small.forEach((one, i) => expect(one.long, String(i)).toBeLessThan((i ? small[i - 1].long : broad.long) / 1.2));
    // Most of the small ones lie where a foot holds the door open, close together, and one lies far off.
    expect(small.filter(({ x, y }) => x > 0.28 && y < 0.11)).toHaveLength(small.length - 1);
    // Its shader goes through all of them, and only there.
    expect(PAINT).toContain(`for (int i = 0; i < ${LEFT.length} && on.y < 0.7; i++)`);
  });

  it("has a clean floor before it: there is no skirting to count from", () => {
    for (const count of [6, 20]) {
      const { plan } = room(count), { toWall } = told(plan), { wall, at } = leafOf(plan, "beside")!;
      const off = (s: number, out: number) => toWall({ x: wall.ox + s * wall.dx + out * wall.nx, y: wall.oz + s * wall.dz + out * wall.nz });
      // From its leaf, a finger's breadth behind the wall, and a step into the room.
      for (const along of [-0.3, 0, 0.3]) for (const out of [-LEAF.back, 0, SKIRT.thick, 0.1]) expect(off(at + along, out)).toBeGreaterThan(0.2);
      // Beside its frame, and along the rest of the wall, it is what is left to the board.
      for (const s of [at - LEAF.wide / 2 - LEAF.frame - 0.001, at + LEAF.wide / 2 + LEAF.frame + 0.001]) for (const out of [SKIRT.thick, 0.05]) expect(off(s, out)).toBeCloseTo(out - SKIRT.thick, 9);
    }
  });

  it("tells the floor of a painted passage of the board there, and that of one lined with lacquer of none", () => {
    const { plan } = room(20), { south, north, x } = plan.passage!, there = { x: x / 2 - 0.2, y: (south + north) / 2 };
    expect(told(plan, false).toWall(there)).toBeCloseTo(0.2 - SKIRT.thick, 9);
    expect(told(plan).toWall(there)).toBeGreaterThan(1);
  });

  it("lets the dust lie along the slats of a passage, and on under them to where the floor ends", () => {
    const { plan } = room(20), { south, north, x } = plan.passage!, z = (south + north) / 2;
    for (const side of [-1, 1]) {
      for (const under of [0.001, 0.006, SLAT.deep - 0.001]) expect(told(plan, false, true).toWall({ x: side * (x / 2 + under), y: z })).toBeCloseTo(-SKIRT.thick, 2);
      expect(told(plan, false, true).toWall({ x: side * (x / 2 - 0.05), y: z })).toBeCloseTo(0.05 - SKIRT.thick, 9);
    }
    // What the floor is told of black panels is from the shader's own table, too.
    expect(FLOOR).toMatch(/#ifdef LACQUER\nconst bool FREE = true;[^\n]*\n#else\nconst bool FREE = false;/);
  });

  it("goes on without a step from before a wall to before the opening in it and through the passage, or what is worn along the wall would end in a straight line", () => {
    const { plan } = room(20), { south, north, x } = plan.passage!, tenth = 1e-4;
    for (const lined of [[true, false], [false, true], [false, false]]) {
      const { toWall } = told(plan, ...(lined as [boolean, boolean])), [low, high] = [Math.min(south, north), Math.max(south, north)];
      let most = 0;
      // Three metres into either room and all through the passage; the edge of the opening itself, and both its ends, are among the places.
      for (const along of [-1.7, -1.2, -x / 2, -0.6, 0.013, 0.6, x / 2, 1.2, 1.7]) for (let z = low - 3; z <= high + 3; z += 0.0317) {
        if (Math.abs(along) >= x / 2 && z > low - 0.01 && z < high + 0.01) continue; // the wall itself
        const at = (dx: number, dz: number) => toWall({ x: along + dx, y: z + dz });
        if (Math.abs(along) > x / 2 || z < low || z > high) most = Math.max(most, Math.abs(at(-tenth, 0) - at(tenth, 0)));
        most = Math.max(most, Math.abs(at(0, -tenth) - at(0, tenth)));
      }
      for (const z of [low, high]) for (const along of [-0.9, -0.3, 0.013, 0.7]) most = Math.max(most, Math.abs(toWall({ x: along, y: z - tenth }) - toWall({ x: along, y: z + tenth })));
      expect(most).toBeLessThan(0.0015);
    }
  });
});

describe("the camera", () => {
  const level: View = { eye: [0, 1.5, 0], ahead: [0, 0, -1], right: [1, 0, 0], up: [0, 1, 0], half: [0.8, 0.5] };

  it("tells how much of a picture something takes, also where it goes on beyond it or behind the visitor", () => {
    const square = (r: number, z: number): Triple[] => [[-r, 1.5 - r, z], [r, 1.5 - r, z], [r, 1.5 + r, z], [-r, 1.5 + r, z]];
    expect(shareOf(square(0.4, -2), level)).toBeCloseTo((0.4 / 2) ** 2 / (0.8 * 0.5), 6);
    expect(shareOf(square(9, -2), level)).toBeCloseTo(1, 6);
    expect(shareOf(square(1, 2), level)).toBe(0);
    // A floor that runs from behind the visitor to the far wall fills what is under the horizon.
    expect(shareOf([[-9000, 0, 90], [9000, 0, 90], [9000, 0, -9000], [-9000, 0, -9000]], level)).toBeCloseTo(0.5, 2);
  });

  it("closes for a picture full of sky and stays as it is before a wall", () => {
    const { plan } = room(20);
    const [first] = plan.rooms;
    const roof = roofNumbers(plan.rooms, SUN_WAY);
    const from = (ahead: Triple, right: Triple, up: Triple): View => ({ eye: [first.cx, 1.5, first.cz], ahead, right, up, half: [0.8, 0.5] });
    expect(closesFor(from([0, 1, 0], [1, 0, 0], [0, 0, 1]), roof, SUN_WAY)).toBeGreaterThan(0.6);
    for (const ahead of [[1, 0, 0], [-1, 0, 0], [0, 0, 1]] as Triple[]) expect(closesFor(from(ahead, [-ahead[2], 0, ahead[0]], [0, 1, 0]), roof, SUN_WAY)).toBeLessThan(0.1);
    // Down into the corner where the sun lies on the floor and on both walls, and into the one across from it.
    const into = (x: number, z: number): View => {
      const [w, h] = [0.68 * x, 0.68 * z];
      return { eye: [first.cx + 0.9 * x, 1.5, first.cz + 0.9 * z], ahead: [w, -0.27, h], right: [-z / Math.SQRT2, 0, x / Math.SQRT2], up: [0.19 * x, 0.96, 0.19 * z], half: [0.8, 0.5] };
    };
    expect(closesFor(into(-1, -1), roof, SUN_WAY)).toBeGreaterThan(0.3);
    expect(closesFor(into(1, 1), roof, SUN_WAY)).toBe(0);
  });

  it("finds no sun in the second room, off whose roof a taller house next door keeps it", () => {
    const { plan } = room(20), roof = roofNumbers(plan.rooms, SUN_WAY);
    const over = (z: number) => plan.rooms.map(({ cx, cz }) => closesFor({ eye: [cx - 2.2, 1.6, cz + z], ahead: [0, -1, 0], right: [1, 0, 0], up: [0, 0, -1], half: [0.4, 0.4] }, roof, SUN_WAY));
    for (const z of [-0.9, -3.4]) {
      const [first, next] = over(z);
      expect(first).toBeGreaterThan(1);
      expect(next).toBe(0);
    }
  });

  it("closes by about a stop for whoever looks into the sun's patch from near by, step by step, and hardly for a view of the whole room", () => {
    const { plan } = room(20);
    const [first] = plan.rooms;
    const roof = roofNumbers(plan.rooms, SUN_WAY);
    // Where the light through the middle of the roof falls: on the wall to the left, or on the floor before it.
    const down = Math.min(roof.high[0] / SUN_WAY[1], (first.x / 2 - 0.4) / SUN_WAY[0], (first.z / 2 - 0.4) / Math.max(SUN_WAY[2], 1e-3));
    const patch: Triple = [first.cx - SUN_WAY[0] * down, Math.max(0, roof.high[0] - SUN_WAY[1] * down), first.cz - SUN_WAY[2] * down];
    /** Someone who stands so far off, towards the room's middle and beyond, and looks at it. */
    const looks = (off: number): View => {
      const eye: Triple = [patch[0] + 0.7 * off, 1.6, patch[2] + 0.7 * off];
      const way = [0, 1, 2].map((k) => patch[k] - eye[k]);
      const ahead = way.map((v) => v / Math.hypot(...way)) as Triple;
      const flat = Math.hypot(ahead[0], ahead[2]);
      const right: Triple = [-ahead[2] / flat, 0, ahead[0] / flat];
      const up: Triple = [right[1] * ahead[2] - right[2] * ahead[1], right[2] * ahead[0] - right[0] * ahead[2], right[0] * ahead[1] - right[1] * ahead[0]];
      return { eye, ahead, right, up, half: [0.73, 0.49] };
    };
    const closes = (off: number) => closesFor(looks(off), roof, SUN_WAY);
    expect(closes(1.6)).toBeGreaterThan(0.8);
    expect(closes(1.6)).toBeLessThan(1.4);
    // Nobody sees it happen: no step of a hand's breadth changes much.
    const steps = Array.from({ length: 40 }, (_, i) => closes(1.5 + 0.1 * i));
    steps.slice(1).forEach((v, i) => expect(Math.abs(v - steps[i])).toBeLessThan(0.13));
    // From the far end of the room it is one bright patch among all else.
    const wide: View = { eye: [first.cx + 0.4 * first.x, 1.6, first.cz + 0.42 * first.z], ahead: [-0.42, 0, -0.9075], right: [0.9075, 0, -0.42], up: [0, 1, 0], half: [0.73, 0.49] };
    expect(closesFor(wide, roof, SUN_WAY)).toBeLessThan(0.15);
  });

  it("opens in the dark where no lit work is before the visitor, and not for one that hangs behind a wall", () => {
    const { plan, solid } = room(20);
    const [door, high] = [doorNumbers(plan.passage), plan.rooms[0].h];
    const to = (eye: Triple, at: Triple): View => {
      const far = Math.hypot(at[0] - eye[0], at[2] - eye[2]);
      const [x, z] = [(at[0] - eye[0]) / far, (at[2] - eye[2]) / far];
      return { eye, ahead: [x, 0, z], right: [-z, 0, x], up: [0, 1, 0], half: [0.7, 0.47] };
    };
    const own = solid.works.filter(({ at }) => at[2] > door[2]);
    const others = solid.works.filter(({ at }) => at[2] < door[3]);
    const stands: Triple = [plan.rooms[0].cx, 1.6, plan.rooms[0].cz];
    for (const work of own) expect(widensFor(to(stands, work.at), solid.works, door, high)).toBe(0);
    // Two paces before the wall beside the passage there is nothing but wall, whatever hangs in the room behind it.
    const wall: Triple = [door[0] + 1, 1.6, door[2]];
    expect(widensFor(to([wall[0], 1.6, wall[2] + 1.5], wall), others, door, high)).toBe(1);
    // Through the passage they are seen, and with no wall between even more of them.
    const across = others.find(({ at, x }) => Math.abs(x[0]) > 0.9 && Math.abs(at[0]) < 0.6)!;
    const through = to([0, 1.6, door[2] + 1], across.at);
    expect(widensFor(through, others, door, high)).toBeLessThan(0.5);
    expect(widensFor(through, others, [0, 0, 0, 0], high)).toBeLessThanOrEqual(widensFor(through, others, door, high));
    // It goes over from one to the other by and by, as the visitor turns.
    const turned = Array.from({ length: 361 }, (_, i) => widensFor(to(stands, [stands[0] + Math.sin((i * Math.PI) / 180), 0, stands[2] - Math.cos((i * Math.PI) / 180)]), own.slice(0, 1), door, high));
    expect(Math.max(...turned)).toBe(1);
    expect(Math.min(...turned)).toBe(0);
    turned.slice(1).forEach((v, i) => expect(Math.abs(v - turned[i])).toBeLessThan(0.35));
  });
});
