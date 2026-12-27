import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { jobOf } from "./light-job";
import { facing, readRoom } from "./light-map";
import { hangingOf, hungWorks, openingOptions } from "./opening";
import { REVEAL } from "./options";
import type { RoomChoices, Triple } from "./options";
import { long } from "./solid";
import { drawnPieces, LEAST, litHere, LIVE, spotAt } from "./straight";

/**
 * What the spots send straight to a wall is told once (D1080): the browser works it out where it knows a piece's lamps, and the tracer lays it on the sheet everywhere else. A piece left out by
 * both would be as dark as if no lamp stood before it, and one that both told would be twice as bright.
 */

const WORKS = Array.from({ length: 14 }, (_, i) => ({ width: [0.5, 0.4, 1.2, 0.9][i % 4], height: [0.7, 0.6, 0.8, 0.9][i % 4] }));
const PASSAGES = ["painted", "black", "slats"] as const;

function told(choices: RoomChoices, works = WORKS) {
  const job = jobOf(works, choices);
  const options = openingOptions({ works, options: choices });
  const plan = hangingOf(hungWorks(works, options).items, options);
  const lit = readRoom(job.room);
  const alone = (i: number) => drawnPieces({ ...lit, pieces: [lit.pieces[i]] }, [], plan.rooms);
  return { job, plan, lit, alone, baked: new Set(job.baked ?? []) };
}
type Told = ReturnType<typeof told>;
const at = ({ o, u, v }: Told["lit"]["pieces"][number], s: number, t: number): Triple => [0, 1, 2].map((k) => o[k] + u[k] * s + v[k] * t) as Triple;
const lamps = (told: Told, i: number) => told.alone(i).some(({ near }) => near.slice(0, 3).some((packed) => packed > 0));

describe("the light a spot sends straight to a wall", () => {
  it("is laid on the sheet in a passage painted like the walls, and nowhere else", () => {
    const { baked, lit, plan } = told({ frames: "black", passage: "painted" });
    // Both its sides, each with its skirting and that one's upper edge.
    expect(baked.size).toBe(6);
    for (const i of baked) {
      const piece = lit.pieces[i];
      expect(piece.stuff).toBe("wall");
      expect(Math.abs(facing(piece)[2])).toBeLessThan(0.01);
      const middle = at(piece, 0.5, 0.5);
      expect(middle[2]).toBeLessThan(plan.passage!.south);
      expect(middle[2]).toBeGreaterThan(plan.passage!.north);
      // It has samples of its own to lay that light on, and shares none with a wall the browser lights.
      const [x, y, w, h] = piece.rect!;
      expect(w * h, `piece ${i}`).toBeGreaterThan(100);
      const beside = lit.pieces.filter((other, k) => !baked.has(k) && other.rect && other.rect[0] < x + w && x < other.rect[0] + other.rect[2] && other.rect[1] < y + h && y < other.rect[1] + other.rect[3]);
      expect(beside).toEqual([]);
    }
  });

  it.each(PASSAGES)("is told by one of the two and not by both, with a passage that is %s", (passage) => {
    const room = told({ frames: "black", passage });
    const burning = room.lit.spots.filter(({ power }) => power > 0);
    let lone = 0;
    room.lit.pieces.forEach((piece, i) => {
      if (!LIVE.includes(piece.stuff)) return expect(room.baked.has(i)).toBe(false);
      expect(room.baked.has(i), `piece ${i}`).toBe(!litHere(piece, room.plan.rooms));
      if (room.baked.has(i)) return expect(lamps(room, i), `piece ${i} twice`).toBe(false);
      // Where one of its own room's lamps shines on it well, the browser has that lamp in its list.
      const own = room.plan.rooms.find((one) => Math.abs(at(piece, 0.5, 0.5)[2] - one.cz) <= one.z / 2 + REVEAL)!;
      const much = Math.max(...burning.filter((spot) => Math.abs(spot.at[2] - own.cz) < own.z / 2).map((spot) => spotAt(spot, at(piece, 0.5, 0.5), facing(piece))));
      if (much < 2 * LEAST) return;
      lone += 1;
      expect(lamps(room, i), `piece ${i} not at all`).toBe(true);
    });
    expect(lone).toBeGreaterThan(60);
  });

  it("does reach into such a passage: the lamps of works beside the opening shine past the edge of its ceiling", () => {
    const { baked, lit, plan } = told({ frames: "black", passage: "painted", hang: [-1.9, 1.9].map((s) => ({ pin: { room: 0, wall: "passage", s, y: 1.5 } })) });
    const front = plan.passage!.south;
    const side = [...baked].map((i) => lit.pieces[i]).find((piece) => long(piece.v) > 2 && facing(piece)[0] > 0.9)!;
    // Half a metre in, at the height of a hand. No lamp hangs in the way, and the way from a lamp has to pass under the edge of the ceiling there.
    const p: Triple = [side.o[0], 1, front - 0.5];
    const through = lit.spots.filter((spot) => {
      const share = (front - spot.at[2]) / (p[2] - spot.at[2]);
      const [x, y] = [0, 1].map((k) => spot.at[k] + (p[k] - spot.at[k]) * share);
      return spot.at[2] > front && Math.abs(x) < plan.passage!.x / 2 && y < plan.passage!.h;
    });
    // More than what the browser leaves out as too little to be seen. In the showroom where it was found missing it adds a third to a half to the evening's light on that wall.
    expect(through.reduce((sum, spot) => sum + spotAt(spot, p, facing(side)), 0)).toBeGreaterThan(LEAST);
  });

  it("asks nothing new of the tracer for any other room, but for the smoke detector over a passage of slats", () => {
    expect(jobOf(WORKS, { frames: "black", passage: "black" })).not.toHaveProperty("baked");
    const { room, baked } = jobOf(WORKS, { frames: "white", passage: "slats", walls: "clay" });
    expect([...new Set(baked!.map((i) => room.stuffs[room.pieces[i][0]]))]).toEqual(["plate"]);
    expect(jobOf(WORKS, { frames: "black", passage: "none" })).not.toHaveProperty("baked");
  });

  it("is left to the browser for the same materials in the tracer, which is handed the list by its door", () => {
    const [tracer, door] = ["trace", "app"].map((name) => readFileSync(`services/light/${name}.py`, "utf8"));
    expect(tracer.match(/^LIVE = \((.*)\)$/m)![1].split(", ").map((name) => name.slice(1, -1))).toEqual([...LIVE]);
    expect(tracer).toContain('job.get("baked", ())');
    expect(door.match(/\{part: job\[part\] for part in \((.*?)\) if part in job\}/)![1]).toContain('"baked"');
  });

  it("asks for no other light for a bench that a small room has no space for", () => {
    const groups: RoomChoices = { frames: "black", passage: "none", hanging: "groups" };
    expect(jobOf(WORKS.slice(0, 6), { ...groups, bench: "leather" })).toEqual(jobOf(WORKS.slice(0, 6), groups));
    expect(jobOf(WORKS, { frames: "black", passage: "none", bench: "leather" })).not.toEqual(jobOf(WORKS, { frames: "black", passage: "none" }));
  });
});

describe("what the tracer is told of the garden", () => {
  const asked = (choices: RoomChoices) => JSON.stringify(jobOf(WORKS, choices));

  it("is the same as ever for a room that has no photograph behind its glass, or no glass: it keeps the light it has", () => {
    for (const choices of [{}, { garden: true }, { cornerEast: true, garden2: true, season: "winter" }] as const) expect(asked({ ...choices, outside: "drawn" })).toBe(asked(choices));
    for (const outside of ["lawn", "court"] as const) expect(asked({ outside })).toBe(asked({}));
  });

  it("is the place the photograph was taken of, whatever the season of the drawn garden is", () => {
    const [drawn, lawn, court] = (["drawn", "lawn", "court"] as const).map((outside) => jobOf(WORKS, { garden: true, outside }));
    expect(new Set([drawn, lawn, court].map(({ outside }) => JSON.stringify(outside))).size).toBe(3);
    // Nothing else of the room changes, or its pieces would not be the ones on show.
    for (const one of [lawn, court]) expect({ ...one, outside: null }).toEqual({ ...drawn, outside: null });
    expect(asked({ garden: true, outside: "lawn", season: "winter" })).toBe(asked({ garden: true, outside: "lawn", season: "summer" }));
    for (const row of [...lawn.outside!, ...court.outside!]) {
      expect(row).toHaveLength(12);
      for (const v of row.slice(0, 3)) expect(v > 0 && v < 0.6).toBe(true);
    }
  });
});
