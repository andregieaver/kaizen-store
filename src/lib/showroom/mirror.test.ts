import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { SHOWROOM_WORKS_MAX } from "../showroom-choices";
import { BOUNCES, BUCKLED, FRAMED, GAP, LEAN, MIRROR, PLATES, platesLaid, RIPPLES, ROUGH, WAVES } from "./glsl/mirror";
import { FRAMES } from "./hanging";
import { hangingOf, hungWorks, openingOptions } from "./opening";
import { jobOf, lightJob } from "./light-job";
import { facing, litRoom, writeRoom } from "./light-map";
import type { RoomChoices, Triple } from "./options";
import { FOLLOWS, kindsOf, paintsOf, raysIn, wordsOf } from "./photo-kinds";
import { COATED, mirrorsOf, SUN_WAY } from "./photo-look";
import { planFor } from "./photo-plan";
import { LETTERS_FRAGMENT, PHOTO_FRAGMENT } from "./photo-shaders";
import { firstMet } from "./rays-test-support";
import { raysOf } from "./rays";
import { wordsInPlace } from "./shader-size-test-support";
import { dot, LEDGE, solidRoom, SPOTS_MOST, STAND_OFF, STUFFS } from "./solid";
import { closesFor, drawnPieces, roofNumbers, type View } from "./straight";

/**
 * A mirror floor and a mirror ceiling (D1080): what the tracer is told of them, and that a ray between the two is followed far enough. A room
 * without them must be asked for just as before they came: its light is kept under a key made of the job, and every room would be traced anew.
 */

const WORKS = [[1.043, 1.05], [0.926, 0.72], [0.915, 1.1], [0.896, 0.72], [0.777, 0.62], [0.79, 0.95], [0.797, 0.8]].map(([width, height]) => ({ width, height }));
const MANY = [...WORKS, ...WORKS].slice(0, 12);

function room(choices: RoomChoices, works = WORKS, broken?: false) {
  const options = openingOptions({ works, options: choices });
  const { shown, items } = hungWorks(works, options);
  const plan = hangingOf(items, options);
  const solid = solidRoom(plan, shown.map(({ width, height }) => ({ width, height, bare: false })), { ...options, broken });
  const lit = litRoom(solid);
  return { plan, solid, lit, rays: raysOf(drawnPieces(lit, solid.works, plan.rooms)) };
}

describe("the job of a room", () => {
  it("is never more than the tracer takes, and in rows as long as it takes them, with as many large works as a showroom hangs", () => {
    const door = [...readFileSync("services/light/app.py", "utf8").matchAll(/\("(\w+)", (\d+), (\d+), (\d+)\)/g)].map(([, name, ...n]) => ({ name, least: Number(n[0]), most: Number(n[1]), count: Number(n[2]) }));
    expect(door.map(({ name }) => name)).toEqual(["pieces", "shut", "touches", "spots", "strips"]);
    const large = Array.from({ length: SHOWROOM_WORKS_MAX }, () => ({ width: 1.2, height: 0.9 }));
    for (const passage of ["none", "black"] as const) {
      const room = jobOf(large, { frames: "black", passage }).room as unknown as Record<string, number[][]>;
      for (const { name, least, most, count } of door) {
        expect(room[name].length, name).toBeGreaterThan(0);
        expect(room[name].length, name).toBeLessThanOrEqual(count);
        const long = room[name].map((row) => row.length);
        expect(Math.min(...long), name).toBeGreaterThanOrEqual(least);
        expect(Math.max(...long), name).toBeLessThanOrEqual(most);
      }
    }
  });

  it("has no more lamps than the tracer takes and the browser's numbers can name, with as many large works in two rows or far apart", () => {
    const [, taken] = readFileSync("services/light/app.py", "utf8").match(/\("spots", \d+, \d+, (\d+)\)/)!;
    expect(Number(taken)).toBe(SPOTS_MOST);
    // Three of them share one number of the look's programs, each in eight bits, and nought is none.
    expect(SPOTS_MOST).toBeLessThan(255);
    const large = Array.from({ length: SHOWROOM_WORKS_MAX }, () => ({ width: 1.5, height: 1 }));
    const options = openingOptions({ works: large, options: { frames: "black", passage: "black" } }), { x, z } = hangingOf(hungWorks(large, options).items, options).rooms[0];
    const walls = [[0, "west", z], [0, "east", z], [1, "west", z], [1, "east", z], [1, "north", x]] as const;
    const most = ([[0.4, 2], [2.2, 1]] as const).map(([gap, rows]) => {
      // As many on each wall, one beside the next, as go on it.
      const hang = walls.flatMap(([room, wall, length]) => {
        const each = rows === 1 ? 4 : Math.floor((length - 1.2) / (1.54 + gap));
        return Array.from({ length: each * rows }, (_, i) => ({ pin: { room, wall, s: ((i % each) - (each - 1) / 2) * (1.54 + gap), y: rows === 1 ? 1.5 : i < each ? 0.95 : 2.1 } }));
      }).slice(0, SHOWROOM_WORKS_MAX);
      const { spots } = jobOf(large, { frames: "black", passage: "black", hang, atLeast: x }).room;
      expect(spots.length).toBeLessThanOrEqual(SPOTS_MOST);
      // Each work has its lamps, whatever else goes without.
      expect(new Set(spots.map((row) => row[12]).filter((work) => work >= 0)).size).toBe(SHOWROOM_WORKS_MAX);
      return spots.length;
    });
    // More than the eighty it once took; and in the longest rooms the last are held back.
    expect(most[0]).toBeGreaterThan(80);
    expect(most[1]).toBeGreaterThan(SPOTS_MOST - 4);
  });

  it("says nothing of mirrors where the room has none", () => {
    // What it says of them is part of its light's key: a line more, and every room without one would be traced anew.
    for (const choices of [{ frames: "canvas", passage: "none" }, { frames: "white", passage: "slats", walls: "clay", floor: "oak", plaques: "below" }] as RoomChoices[]) {
      expect(Object.keys(jobOf(MANY, choices)).filter((part) => part !== "baked")).toEqual(["room", "colours"]);
    }
  });

  it("names a room's mirrors, each with what it leaves of the light", () => {
    const plain: RoomChoices = { frames: "black", passage: "none" };
    expect(jobOf(WORKS, plain)).not.toHaveProperty("mirrors");
    const both = lightJob(WORKS, { ...plain, floor: "mirror", ceiling: "mirror", ceilingTint: "gold" })!.mirrors!;
    expect(Object.keys(both)).toEqual(["floor", "ceiling"]);
    // A floor's coat has hardly a colour; behind glass gold keeps the blue, and plain silver a tenth to a quarter, least of the green.
    for (const share of both.floor!) expect(share).toBeGreaterThan(0.85);
    expect(both.ceiling![2]).toBeLessThan(0.4);
    const { ceiling } = lightJob(WORKS, { ...plain, ceiling: "mirror" })!.mirrors!;
    for (const share of ceiling!) expect(share).toBeGreaterThan(0.75);
    for (const share of ceiling!) expect(share).toBeLessThan(0.9);
    expect(ceiling![1]).toBe(Math.max(...ceiling!));
    // What the floor is under its coat is told for a mirror floor alone.
    const { mirrors, coated } = lightJob(WORKS, { ...plain, floor: "mirror" })!;
    expect([mirrors, coated]).toEqual([{ floor: both.floor }, COATED]);
    expect(lightJob(WORKS, { ...plain, ceiling: "mirror" })).not.toHaveProperty("coated");
  });

  it("is the same room under a mirror floor, piece for piece, and has the ledge's strips to show under a mirror ceiling", () => {
    const choices = { frames: "black", passage: "none" } as const;
    expect(jobOf(WORKS, { ...choices, floor: "mirror" }).room).toEqual(jobOf(WORKS, choices).room);
    // A beam hangs under the one and not under the other (breaks.ts): but for that they are the same.
    const [plain, ceiling] = [choices, { ...choices, ceiling: "mirror" } as const].map((all) => writeRoom(room(all, WORKS, false).lit));
    const strip = STUFFS.indexOf("strip");
    const more = ceiling.pieces.filter((row) => row[0] === strip && row[4] > 3);
    // One for each lamp that lies up there.
    expect(more).toHaveLength(ceiling.strips.filter((row) => row[12] === 0 && row[1] > 2).length);
    expect(more.length).toBeGreaterThan(8);
    // Nothing else is another, down to its place on the sheet of light.
    expect(ceiling.pieces.filter((row) => !more.includes(row))).toEqual(plain.pieces);
  });
});

describe("a mirror ceiling", () => {
  it("shows the strip on each ledge, turned the way its lamp shines", () => {
    const { plan, solid, lit, rays } = room({ frames: "black", passage: "none", ceiling: "mirror" });
    const [one] = plan.rooms;
    const strips = lit.pieces.filter((p) => p.stuff === "strip" && p.o[1] > one.h - LEDGE.under - LEDGE.thick);
    expect(strips).toHaveLength(solid.strips.filter((s) => s.group === "strips" && s.at[1] > 2).length);
    expect(strips.length).toBeGreaterThan(8);
    for (const strip of strips) {
      const middle = [0, 1, 2].map((k) => strip.o[k] + (strip.u[k] + strip.v[k]) / 2) as Triple;
      const lamp = solid.strips.find((s) => Math.hypot(...s.at.map((v, k) => v - middle[k])) < 1e-6)!;
      expect(dot(facing(strip), lamp.way)).toBeCloseTo(1, 6);
      // A ray that comes down from the glass over it finds it.
      const from: Triple = [middle[0] + lamp.way[0] * 0.2, middle[1] + lamp.way[1] * 0.2, middle[2] + lamp.way[2] * 0.2];
      const met = firstMet(rays, from, lamp.way.map((v) => -v) as Triple)!;
      expect(STUFFS[met.info % 64]).toBe("strip");
    }
  });
});

it("gives a frame no ghost in a mirror where a sheet of the wall ends just beside it", () => {
  // The shader's own lines by which a look that goes past the end of one piece shares its dot with what lies there, run here: what the first has of the dot, all told, if it took so much of
  // it by itself, its end is five metres off, and the next thing so far.
  const words = /float beyond_ =[\s\S]*?break;/.exec(PHOTO_FRAGMENT)![0].replaceAll("float ", "let ").replace("break;", "return takes + sum;");
  const run = new Function("met", "shares", "takes", `const wide = 0.0026, reach = 9, uDot = 0.00064, again = true, nearer = 1, { min, max } = Math;
    let sum = 0, through = 1, beside = 0; ${words} } return takes + sum + beside;`);
  const has = (far: number, takes: number, more = 0.5, alone = 0) => run({ far }, { x: more, y: alone, z: 5 }, takes) as number;
  // Where the wall's next sheet goes on, by where the middle of the dot lies.
  expect(has(5, 0.7)).toBeCloseTo(1, 6);
  expect(has(5, 0.2)).toBeCloseTo(0.7, 6);
  // Past a true edge one sees what lies further off.
  expect(has(6, 0.2)).toBeCloseTo(0.2, 6);
  // And what stands out before the wall hides that end of the sheet, however little it does: there is no looking past it.
  expect(has(5 - STAND_OFF - FRAMES.black.depth, 0.2)).toBeCloseTo(1, 6);
  // The cut edge of a work's card, thinner than a dot, has as much of it as the dots beside have of the card, and the picture has the rest: whole, it would be a white dot on that edge.
  expect(has(5.002, 0, 0.6, 0.6)).toBeCloseTo(0.6, 6);
  // The top of a skirting has no more than its own width, though its plane runs far back; and a thin rod before a wall is seen wider than that, or it would be lost.
  expect(has(5.01, 0.05, 0.1, 0.6)).toBeCloseTo(0.15, 6);
  expect(has(7, 0.05, 0.1, 0.6)).toBeCloseTo(0.65, 6);
});

describe("the cassettes of a mirror ceiling", () => {
  it("are laid out so that none is cut to a sliver at a wall", () => {
    const choices: RoomChoices = { frames: "black", passage: "none", floor: "mirror", ceiling: "mirror" };
    // The least that is left of one at a wall, as a share of its size: half of it, and a quarter where two rooms share the joints.
    for (const [works, rooms, least] of [[WORKS.slice(0, 1), 1, 0.45], [WORKS.slice(0, 3), 1, 0.45], [WORKS, 1, 0.45], [MANY, 2, 0.24]] as const) {
      const { plan } = room({ ...choices, passage: rooms > 1 ? "slats" : "none" }, [...works]);
      expect(plan.rooms).toHaveLength(rooms);
      const { walls } = roofNumbers(plan.rooms, SUN_WAY);
      const laid = platesLaid(walls);
      [0, 1].forEach((axis) => {
        for (const wall of walls.slice(0, rooms)) {
          for (const [at, way] of [[wall[2 * axis], 1], [wall[2 * axis + 1], -1]]) {
            const joints = Array.from({ length: 200 }, (_, i) => laid[axis] + (i - 100) * PLATES[axis]);
            expect(Math.min(...joints.map((one) => way * (one - at)).filter((off) => off > -1e-6))).toBeGreaterThan(least * PLATES[axis]);
          }
        }
      });
    }
  });
});

describe("polished metal overhead", () => {
  // From a work's middle up to the ceiling, about.
  const UP = 2;

  it("breaks what is mirrored across a joint by a finger's breadth or two, and softens it until a label cannot be read", () => {
    // Two cassettes side by side lean opposite ways: so far apart lie the two halves of a picture, at least and at most.
    const [least, most] = [LEAN.least, LEAN.most].map((lean) => 2 * (2 * lean) * UP);
    expect(least).toBeGreaterThan(0.008);
    expect(most).toBeLessThan(0.035);
    // A fifth of a degree is what a fitter leaves.
    expect((Math.atan(LEAN.most) * 180) / Math.PI).toBeLessThan(0.25);
    // No letter on a label is taller than four millimetres, no frame narrower than two centimetres: half of the light from there lies within so much on either side.
    const soft = 2 * ROUGH.ceiling * UP;
    expect(soft).toBeGreaterThan(0.004);
    expect(soft).toBeLessThan(0.01);
    // It is a mirror all the same: clearer than the floor, and broken by more than it is soft.
    expect(ROUGH.ceiling).toBeLessThan(ROUGH.floor / 2);
    expect(most).toBeGreaterThan(2 * soft);
    // What is straight shivers in it by some millimetres, and by no more than half a frame's breadth: with three times as much the strips along the walls were as wavy as a rope.
    expect(2 * BUCKLED * UP).toBeGreaterThan(0.002);
    expect(2 * 1.5 * BUCKLED * UP).toBeLessThan(0.01);
    // What hangs a hand's breadth under it is sharp.
    expect(2 * ROUGH.ceiling * 0.1).toBeLessThan(0.001);
  });

  it("goes on with what runs up a wall, on a walk and at rest alike", () => {
    const choices: RoomChoices = { frames: "black", passage: "none", ceiling: "mirror" };
    const kind = { words: kindsOf(room(choices).lit.pieces, { floor: "concrete", mirrors: true, garden: false }), rays: raysIn(openingOptions({ works: WORKS, options: choices })) };
    const without = PHOTO_FRAGMENT.replace("looseMet(o, q, fn, d, cone);", ";");
    expect(without).not.toBe(PHOTO_FRAGMENT);
    // Each program that follows the ceiling's rays is longer by it: the one at rest once lacked it, and the duct went out as soon as one stood still.
    const { early, walked } = paintsOf("ceiling", kind);
    for (const paint of [early, walked, FOLLOWS]) {
      const [all, less] = [PHOTO_FRAGMENT, without].map((text) => wordsInPlace(text, wordsOf(kind, paint)));
      expect(all - less, paint.join(" ")).toBeGreaterThan(100);
    }
  }, 30_000);

  it("ends in a frame round the opening that is as wide as the paint knows it, and lies clear of all else that hangs there", () => {
    const { plan } = room({ frames: "black", passage: "none", ceiling: "mirror" });
    const [one] = plan.rooms;
    const { roof, walls } = roofNumbers(plan.rooms, SUN_WAY);
    expect(FRAMED).toBeGreaterThan(0.02);
    // As far as the lamps' rail there is a mirror still.
    expect(walls[0][1] - (roof[0][0] + roof[0][2] + FRAMED)).toBeGreaterThan(0.8);
    // A second opening that is not there is told as one of no size, far outside: no frame lies about it in the room.
    expect(roof[1]).toEqual([1000, 1000, 0, 0]);
    expect(one.cx + one.x).toBeLessThan(900);
  });
});

it("leaves a gap before that frame which is as wide however few dots see it, and wherever they lie", () => {
  // The shader's own lines, run here for all the dots in a row across it: those on the frame's side and those on the cassettes'.
  const [, body] = /float gapAt\(vec2 off, vec2 foot\) \{([^]*?)\n\}/.exec(MIRROR)!;
  const takes = new Function("off", "foot", "{ min, max }", `const clamp = (x, a, b) => min(max(x, a), b); ${body.replaceAll("float ", "const ")}`);
  for (const dot of [0.002, 0.011, 0.03]) {
    for (const at of [0, 0.3, 0.8]) {
      const across = Array.from({ length: 80 }, (_, i) => FRAMED + (i - 20 + at) * dot);
      const sums = [across.map((x) => takes({ x, y: -1 }, { x: dot, y: 9 }, Math)), across.map((y) => takes({ x: -1, y }, { x: 9, y: dot }, Math))].map((row) => row.reduce((sum: number, one: number) => sum + one * dot, 0));
      for (const sum of sums) expect(sum).toBeCloseTo(GAP, 6);
    }
  }
});

describe("a ray between a mirror floor and a mirror ceiling", () => {
  it("is followed until it meets the room, from wherever a visitor looks", () => {
    const { plan, rays } = room({ frames: "black", passage: "none", floor: "mirror", ceiling: "mirror" });
    const [one] = plan.rooms;
    let [rest, all, most] = [0, 0, 0];
    for (const [x, z] of [[0, 0], [1.6, 2.6], [-2.2, -2.9]]) {
      for (let i = 0; i < 24; i += 1) {
        for (let j = 0; j < 12; j += 1) {
          // All round, and as far up and down as a picture reaches that is itself held a little up or down.
          const [turn, pitch] = [(i / 24) * 2 * Math.PI, ((j + 0.5) / 12 - 0.5) * 2 * 0.75];
          let [p, d]: [Triple, Triple] = [[one.cx + x, 1.6, one.cz + z], [Math.sin(turn) * Math.cos(pitch), Math.sin(pitch), -Math.cos(turn) * Math.cos(pitch)]];
          let mirrors = 0;
          for (; mirrors <= 20; mirrors += 1) {
            const met = firstMet(rays, p, d);
            // A hair between two pieces: a look that goes out there is left alone, as the shader leaves it.
            if (!met) break;
            const [stuff, y] = [STUFFS[met.info % 64], p[1] + d[1] * met.far];
            if (stuff !== "floor" && !(stuff === "ceiling" && d[1] > 0 && Math.abs(y - one.h) < 1e-4)) break;
            p = [p[0] + d[0] * met.far, y - Math.sign(d[1]) * 1e-3, p[2] + d[2] * met.far];
            d = [d[0], -d[1], d[2]];
          }
          all += 1;
          most = Math.max(most, mirrors);
          // The last ray a dot has must be left for what it meets at the end.
          if (mirrors > BOUNCES.mirror - 1) rest += 1;
        }
      }
    }
    expect(most).toBeGreaterThan(1);
    expect(rest / all).toBeLessThan(0.002);
    // And a room without a mirror pays for no more than it did.
    expect(BOUNCES.plain).toBe(3);
  });

  it("brings the sun up from a mirror floor to the walls it does not reach itself", () => {
    const { plan, rays } = room({ frames: "black", passage: "none", floor: "mirror" });
    const [one] = plan.rooms;
    const roof = roofNumbers(plan.rooms, SUN_WAY);
    const [cx, cz, a, b] = roof.roof[0];
    const down: Triple = [SUN_WAY[0], -SUN_WAY[1], SUN_WAY[2]];
    // Up the wall on the left the light of the mirrored sun ends where a ray to it finds the roof's glass by way of the floor.
    const lit = (y: number, z: number) => {
      const p: Triple = [one.cx - one.x / 2 + 0.001, y, z];
      const floor = firstMet(rays, p, down)!;
      if (STUFFS[floor.info % 64] !== "floor") return false;
      const q: Triple = [p[0] + down[0] * floor.far, 0.001, p[2] + down[2] * floor.far];
      const up = firstMet(rays, q, SUN_WAY)!;
      // The same as the shader's own two steps: the opening told by its measures (sunBack, sunAt), whose edges the well and the bars narrow.
      const far = (roof.high[0] - q[1]) / SUN_WAY[1];
      const inside = Math.abs(q[0] + SUN_WAY[0] * far - cx) < a && Math.abs(q[2] + SUN_WAY[2] * far - cz) < b;
      const free = STUFFS[up.info % 64] === "pane";
      if (free) expect(inside).toBe(true);
      return free;
    };
    const heights = Array.from({ length: 60 }, (_, i) => 0.05 + i * 0.055);
    const seen = heights.filter((y) => [-2.4, -2.1, -1.8, -1.5].some((z) => lit(y, one.cz + z)));
    expect(seen.length).toBeGreaterThan(20);
    // Light that falls at 48 degrees from an opening whose far edge is 1.2 m from the middle: worked out by hand it goes up to three metres.
    expect(Math.max(...seen)).toBeGreaterThan(2.4);
    expect(Math.max(...seen)).toBeLessThan(3.2);
  });
});

describe("the camera before a mirror", () => {
  it("closes for a sky that is seen again in the floor", () => {
    const { plan } = room({ frames: "black", passage: "none" });
    const [one] = plan.rooms;
    const roof = roofNumbers(plan.rooms, SUN_WAY);
    // Down at the floor in the middle of the room, away from the sun's own patch, and close enough to see little but the roof's opening in it: under its coat it is stone, and shows half of it.
    const down: View = { eye: [one.cx + 1.2, 1.6, one.cz + 2.2], ahead: [0, -0.8, -0.6], right: [1, 0, 0], up: [0, 0.6, -0.8], half: [0.35, 0.22] };
    const [plain, mirror] = [closesFor(down, roof, SUN_WAY), closesFor(down, roof, SUN_WAY, 0, [true, false])];
    expect(mirror).toBeGreaterThan(plain);
    // By a mirror ceiling, too, what lies on the floor counts twice for whoever looks up at it.
    const up: View = { ...down, eye: [one.cx + 1.2, 1.6, one.cz - 1], ahead: [-0.5, 0.86, 0], right: [0, 0, -1], up: [0.86, 0.5, 0] };
    expect(closesFor(up, roof, SUN_WAY, 0, [false, true])).toBeGreaterThanOrEqual(closesFor(up, roof, SUN_WAY));
  });
});

it("shows the store's name and the stickers as pale as the wall they are on, and with the floor's own stone over them", () => {
  // The words of the room's own program for what a ray finds in a mirror, and what the lettering's has of them.
  const [, poured, metal] = /lost = SILVERED && shown == 0 \? (\w+)\(met\.far\) : (\w+);/.exec(PHOTO_FRAGMENT)!, around = Number(/around = ([\d.]+) \* min\(/.exec(PHOTO_FRAGMENT)![1]);
  expect(LETTERS_FRAGMENT).toContain(`pale = ${metal};`);
  expect(LETTERS_FRAGMENT).toContain(`if (SILVERED && uIn == 0) { pale = ${poured}(far); stone = vec3(0.006) + stoneOf(`);
  const end = new Function("own", "L", "uHeld", "uUsual", "pale", "leaves", "stone", "min", "mix", "vec3", `return ${/outColor = vec4\(pressed\((.+)\), own\.a\);/.exec(LETTERS_FRAGMENT)![1]};`);
  const seen = (tone: number, pale: number, leaves: number, stone: number) => end({ rgb: tone }, 0.9, 1, 1, pale, leaves, stone, Math.min, (a: number, b: number, k: number) => a + (b - a) * k, Number) as number;
  for (const tone of [0.02, 0.8]) {
    expect(seen(tone, 0.2, 0.45, 0.12)).toBeCloseTo(0.45 * (0.8 * tone * 0.9 + 0.2 * around * 0.9) + 0.12 * 0.9, 9);
    // On the wall itself there is nothing of either.
    expect(seen(tone, 0, 1, 0)).toBeCloseTo(0.9 * tone, 9);
  }
});

it("shows them overhead in the metal alone, and not in the sky where the ceiling is open", () => {
  // The paint's own word for where a mirror hangs, run here for places so far past the opening's side.
  const [, says] = /int mirrorOf\(int stuff, vec3 p, vec3 n\) \{([^]+?)\n\}/.exec(MIRROR)!;
  const mirrorOf = new Function("stuff", "p", "n", "uMirror", "uHigh", "offOpening", "max", says.replace("vec2 off", "const off"));
  const ceiling = STUFFS.indexOf("ceiling");
  const past = (far: number) => mirrorOf(ceiling, { y: 4.2, xz: far }, { y: -1 }, [{ a: 1 }, { a: 1 }], { y: 4.2 }, (x: number) => ({ x, y: -1 }), Math.max) as number;
  expect([-1, 0, 0.9 * FRAMED, FRAMED + 0.001, 1].map(past)).toEqual([-1, -1, -1, 1, 1]);
  expect(LETTERS_FRAGMENT).toMatch(new RegExp(`if \\(uIn == 1 && mirrorOf\\(${ceiling}, on, n\\) < 0 \\|\\| [^;]+\\) discard;`));
});

it("has a floor that mirrors little at one's feet and nearly all far off, and is sharp and clear where things stand on it alone", () => {
  // The shader's own formulas, run here.
  const told = (name: string) => {
    const [, given, gives] = new RegExp(`float ${name}\\(float (\\w+)\\) \\{ return (.+); \\}`).exec(MIRROR)!;
    const run = new Function(given, "pow", "exp", `return ${gives};`);
    return (x: number) => run(x, Math.pow, Math.exp) as number;
  };
  // How much its coat throws back of a look so many degrees from straight down, as any polish does.
  const coat = (degrees: number) => told("coatOf")(Math.cos((degrees * Math.PI) / 180));
  expect(coat(0)).toBeCloseTo(COATED.mirrors, 3);
  expect(coat(0)).toBeLessThan(0.4);
  expect(coat(75)).toBeGreaterThan(0.45);
  expect(coat(88)).toBeGreaterThan(0.85);
  // Half of the light from a thing so far off, there and back at twice the slope, lies within so many metres of where it would be in a floor without a flaw.
  const off = (far: number) => 2 * ROUGH.floor * far;
  expect(off(0.1)).toBeLessThan(0.002);
  expect(off(3)).toBeGreaterThan(0.02);
  expect(off(3)).toBeLessThan(0.05);
  // And a long straight line there swims by about a centimetre, less than it is soft.
  expect(2 * WAVES * 3).toBeGreaterThan(0.005);
  expect(2 * WAVES * 3).toBeLessThan(off(3) / 2);
  // Its ripples bend that line by nearly as much again, and never by as much as it is soft.
  expect(2 * RIPPLES * 3).toBeGreaterThan(0.005);
  expect(2 * 1.7 * RIPPLES * 3).toBeLessThan(off(3));
  // How much of the light from there goes astray in the coat: next to none of what stands on it, and never as much as would hide the room.
  const pales = told("palesOf");
  expect(pales(0.1)).toBeLessThan(0.02);
  expect(pales(1.5)).toBeGreaterThan(0.1);
  expect(pales(20)).toBeLessThan(0.4);
});

it("tints a mirror as its owner chose, and a floor that is none not at all", () => {
  const options = openingOptions({ works: WORKS, options: { floor: "mirror", floorTint: "smoke" } });
  expect(mirrorsOf(options).floor![0]).toBeLessThan(0.4);
  expect(mirrorsOf(openingOptions({ works: WORKS, options: { floor: "oak", floorTint: "smoke" } }))).toEqual({});
});

it("shows a full room's works as finely as a small one's on a computer, and no finer than a phone has memory for", () => {
  expect([planFor(false).small(20), planFor(false).small(20, true), planFor(true).small(20, true)]).toEqual([256, 512, 256]);
});
