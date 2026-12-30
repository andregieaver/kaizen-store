import { describe, expect, it } from "vitest";

import { FRAME_AT, glassOf, PROFILE, slatTurn } from "./glass-pieces";
import type { Glass } from "./glass-pieces";
import { builtStretch, FRAMES, outerSize, planHanging, wallsOf } from "./hanging";
import { jobOf } from "./light-job";
import { facing, litRoom } from "./light-map";
import type { Piece } from "./light-map";
import { BLIND } from "./options";
import type { RoomChoices, Triple } from "./options";
import { raysOf } from "./rays";
import { firstMet } from "./rays-test-support";
import { cross, dot, SKIRT, solidRoom, STUFFS } from "./solid";
import type { SolidWork } from "./solid";
import { drawnPieces } from "./straight";

/** The photoreal room's glass on the garden (D1080): the window walls, the corner windows and their blinds as solid things. */

const works = (count: number): SolidWork[] => Array.from({ length: count }, (_, i) => ({ width: [0.5, 0.9, 1.2][i % 3], height: [0.7, 0.6, 0.8][i % 3], bare: false }));
const GLASS = ["garden", "cornerWest", "cornerEast", "garden2", "corner2West", "corner2East"] as const;

function room(two: boolean, on: readonly boolean[], blinds: "none" | "vertical", turn = 0.76, count = two ? 14 : 5) {
  const hung = works(count);
  const [garden, west, east, garden2, west2, east2] = on;
  const plan = planHanging(hung.map((work) => outerSize(work.width, work.height, FRAMES.black)), { rooms: two ? 2 : 1, garden, corners: { west, east }, second: { garden: garden2, corners: { west: west2, east: east2 } } });
  const solid = solidRoom(plan, hung, { frames: "black", passage: two ? "black" : "none", plaques: "beside", blinds, blindTurn: turn, cornerBlinds: blinds, cornerBlindTurn: turn });
  return { plan, solid, lit: litRoom(solid) };
}
/** A room's three kinds of glass in every combination; with a second room every one of its own too, each beside another of the first's. */
const each = (two: boolean) => Array.from({ length: 8 }, (_, i) => Array.from({ length: 6 }, (_, k) => (k < 3 ? Boolean(i & (1 << k)) : two && Boolean((7 - ((i * 3) % 8)) & (1 << (k - 3))))));

function ways(count: number, seed: number): Triple[] {
  let at = seed;
  const chance = () => (at = (at * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, () => {
    const [up, round] = [2 * chance() - 1, 2 * Math.PI * chance()];
    const flat = Math.sqrt(1 - up * up);
    return [flat * Math.cos(round), up, flat * Math.sin(round)];
  });
}

/** Every piece a ray goes through, the nearest first. */
function through<P extends Pick<Piece, "o" | "u" | "v" | "stuff" | "hole">>(pieces: readonly P[], from: Triple, way: Triple) {
  return pieces
    .flatMap((piece) => {
      const n = cross(piece.u, piece.v);
      const down = dot(n, way);
      if (Math.abs(down) < 1e-12) return [];
      const far = dot([piece.o[0] - from[0], piece.o[1] - from[1], piece.o[2] - from[2]], n) / down;
      if (far < 1e-6) return [];
      const q = [0, 1, 2].map((i) => from[i] + way[i] * far - piece.o[i]) as Triple;
      const [s, t] = [dot(cross(q, piece.v), n) / dot(n, n), dot(cross(piece.u, q), n) / dot(n, n)];
      const r = Math.hypot(2 * s - 1, 2 * t - 1);
      return s < 0 || s > 1 || t < 0 || t > 1 || (piece.hole >= 0 && (r > 1 || r < piece.hole)) ? [] : [{ piece, far, from: down }];
    })
    .sort((a, b) => a.far - b.far);
}
const eyesOf = (plan: ReturnType<typeof room>["plan"]): Triple[] => plan.rooms.map((one) => [one.cx + 0.31, 1.52, one.cz + 0.83]);

describe("a room with glass on the garden", () => {
  it.each([false, true])("is shut but for its glass, whichever of it an owner has (two rooms: %s)", (two) => {
    const all = each(two);
    for (const [i, on] of all.entries()) {
      const { plan, solid, lit } = room(two, on, i % 2 ? "vertical" : "none", 0.76, 3);
      const rays = raysOf(drawnPieces(lit, solid.works, plan.rooms));
      expect(rays.deep).toBeLessThan(24);
      for (const eye of eyesOf(plan)) {
        for (const way of ways(150, 7 + i)) {
          const hit = firstMet(rays, eye, way);
          expect(hit, `${GLASS.filter((_, k) => on[k]).join(", ")}: a ray towards ${way.map((v) => v.toFixed(2)).join(", ")} leaves the room`).not.toBeNull();
        }
      }
    }
  });

  it.each([
    [[true, false, false], "none"],
    [[true, false, true], "vertical"],
    [[false, true, true], "vertical"],
    [[true, true, true, true, true, true], "vertical"],
    [[false, true, false, true, false, false], "none"],
  ] as const)("is seen from its right side, and nothing stands behind a pane (%j, blinds %s)", (on, blinds) => {
    const { plan, solid, lit } = room(on.length > 3, on, blinds, 0.62);
    const shut = solid.shut.map((sheet) => ({ ...sheet, hole: sheet.cut?.kind === "hole" ? -2 : -1 }));
    let out = 0;
    for (const eye of eyesOf(plan)) {
      for (const way of ways(420, 5)) {
        const met = through(lit.pieces, eye, way);
        expect(met.length).toBeGreaterThan(0);
        // A ray may just enter a lamp's head and meet it from within.
        const at = [0, 1, 2].map((i) => eye[i] + way[i] * met[0].far);
        if (solid.spots.some((spot) => Math.hypot(...at.map((v, i) => v - spot.at[i])) < 0.2)) continue;
        expect(met[0].from, `${met[0].piece.stuff} is seen from behind towards ${way.map((v) => v.toFixed(2)).join(", ")}`).toBeLessThan(1e-9);
        if (met[0].piece.stuff !== "window") continue;
        out += 1;
        // Beyond the glass there are only its own frames, those of another window, or the house's own walls seen from outside.
        expect(["metal", "window", "joint", undefined]).toContain(met[1]?.piece.stuff);
        expect(through(shut.filter((sheet) => sheet.hole === -1), eye, way).filter(({ far }) => far < met[0].far + 0.2)).toEqual([]);
      }
    }
    if (blinds === "none" || on[0]) expect(out).toBeGreaterThan(blinds === "none" ? 40 : 3);
  });

  it("ends the skirting in a window's post, and against the glass: from nowhere does one look behind it", () => {
    for (const on of [[true, false, false], [false, true, true], [true, true, false], [true, true, true, true, true, true]]) {
      const { plan, lit } = room(on.length > 3, on, "none");
      for (const [i, eye] of eyesOf(plan).entries()) {
        const one = plan.rooms[i];
        let boards = 0;
        for (const wall of wallsOf(one)) {
          const [from, to] = builtStretch(plan, one, wall);
          for (const end of [from, to])
            for (const off of [-0.3, -0.06, -0.03, -0.013, -0.011, -0.002, 0.002, 0.011, 0.013, 0.03, 0.06, 0.3])
              for (const y of [0.01, 0.05, 0.069, 0.08]) {
                const s = Math.min(Math.max(end + off, 0.0005), wall.length - 0.0005);
                const [hit] = through(lit.pieces, eye, [wall.ox + wall.dx * s - eye[0], y - eye[1], wall.oz + wall.dz * s - eye[2]]);
                expect(hit.from, `${hit.piece.stuff} at ${s.toFixed(3)} of the ${wall.name} wall is seen from behind`).toBeLessThan(1e-9);
                expect(["gap", "back"]).not.toContain(hit.piece.stuff);
                boards += Number(hit.piece.stuff === "wall" && hit.piece.o[1] + hit.piece.v[1] < SKIRT.high + 1e-9);
              }
        }
        expect(boards).toBeGreaterThan(20);
      }
    }
  });

  it("hangs its slats as the ordinary look does, the second room's as in a mirror", () => {
    const { plan } = room(true, [true, true, false, true, false, false], "vertical");
    const [first, second, end, side] = glassOf(plan, { blinds: "vertical", blindTurn: 0.76, cornerBlinds: "vertical", cornerBlindTurn: 0.5 });
    expect([first.along, second.along]).toEqual([[0, 0, 1], [0, 0, -1]]);
    expect([first.out, end.out, side.out]).toEqual([[1, 0, 0], [0, 0, 1], [-1, 0, 0]]);
    expect(first.row!.count).toBe(Math.round(first.long / 0.079));
    expect(first.row!.count * first.row!.pitch).toBeCloseTo(first.long, 9);
    expect((first.row!.turn * 180) / Math.PI).toBeCloseTo(0.52 * 87, 9);
    expect([slatTurn(0), slatTurn(0.5), slatTurn(1)].map((turn) => Math.round((turn * 180) / Math.PI))).toEqual([-87, 0, 87]);
    // The end wall's row runs to the corner, and the side wall's stops short of it.
    expect(end.row!.first).toBeLessThan(0.06);
    expect(side.row!.first).toBeGreaterThan(0.17);
  });

  it("has two faces and two edges to every slat, their pattern told from the slat's middle", () => {
    const { plan, lit } = room(false, [true, false, false], "vertical", 0.3);
    const row = glassOf(plan, { blinds: "vertical", blindTurn: 0.3 })[0].row!;
    const slats = lit.pieces.filter((piece) => piece.stuff === "blind");
    expect(slats).toHaveLength(4 * row.count);
    slats.forEach((piece, i) => {
      const place = piece.at[0] / 0.25 - Math.floor(i / 4) - 0.5;
      expect(Math.abs(place * 0.25)).toBeCloseTo(0.0445, 6);
      expect(piece.rect).not.toBeNull();
      // Wide across the cloth, and light enough on the sheet: at most a twentieth of it for a whole wall.
      if (Math.abs(piece.at[2]) > 0.01) expect(piece.rect![2]).toBeGreaterThanOrEqual(6);
    });
    expect(slats.reduce((sum, { rect }) => sum + rect![2] * rect![3], 0) / lit.size ** 2).toBeLessThan(0.05);
    // The two faces of a slat look away from one another.
    expect(dot(facing(slats[0]), facing(slats[2]))).toBeCloseTo(-1, 9);
  });
});

describe("the frame of a window", () => {
  const { plan, solid, lit } = room(true, [true, true, true, false, false, true], "none");
  const glasses = glassOf(plan);
  const frame = lit.pieces.filter(({ stuff, at }) => stuff === "rubber" || (stuff === "metal" && at[0] < FRAME_AT / 2));
  /** How far in from a stretch's pane a place lies, how far along it, and how high. */
  const seenFrom = (g: Glass, p: Triple): Triple => [dot([g.o[0] - p[0], 0, g.o[2] - p[2]], g.out), dot([p[0] - g.o[0], 0, p[2] - g.o[2]], g.along), p[1]];
  const corners = ({ o, u, v }: Pick<Piece, "o" | "u" | "v">) => [0, 1, 2, 3].map((k) => o.map((c, i) => c + (k & 1 ? u[i] : 0) + (k & 2 ? v[i] : 0)) as Triple);
  /** Whether a place is at this stretch, and not at another one's. */
  const by = (g: Glass, p: Triple) => { const [in_, along] = seenFrom(g, p); return Math.abs(in_) < 0.1 && along > -0.1 && along < g.long + 0.1; };

  it("is as deep as a real one, and nothing of it stands in the way of the blinds", () => {
    expect(PROFILE.post - PROFILE.back).toBeGreaterThanOrEqual(0.06);
    expect(PROFILE.post - PROFILE.back).toBeLessThanOrEqual(0.08);
    expect(PROFILE.post).toBeLessThan(BLIND.inside - BLIND.wide / 2);
    for (const g of glasses) {
      const deep = frame.filter((piece) => corners(piece).every((p) => by(g, p))).flatMap((piece) => corners(piece).map((p) => seenFrom(g, p)[0]));
      expect(Math.max(...deep)).toBeCloseTo(PROFILE.post, 9);
      expect(Math.min(...deep)).toBeCloseTo(-PROFILE.cap, 9);
    }
  });

  it("goes from post to post without a gap, at the foot and at the head, and tells the shader where on it a place is", () => {
    const ends = (g: Glass) => [0, g.long].map((s) => [g.o[0] + g.along[0] * s, g.o[2] + g.along[2] * s]);
    for (const [i, g] of glasses.entries()) {
      // Where another stretch's frame comes round the corner this one's ends against it.
      const [from_, to] = ends(g).map((here) => (glasses.slice(0, i).flatMap(ends).some((there) => Math.hypot(there[0] - here[0], there[1] - here[1]) < 1e-6) ? PROFILE.post + 0.001 : 0.001));
      for (const y of [0.002, 0.03, PROFILE.foot + 0.005, g.high - PROFILE.over - 0.03]) {
        // Straight at the glass, from right before the frame.
        for (let s = from_; s < g.long - to; s += 0.0137) {
          const from: Triple = [0, 1, 2].map((i) => g.o[i] + g.along[i] * s - g.out[i] * (PROFILE.post + 0.001) + (i === 1 ? y : 0)) as Triple;
          const [hit] = through(lit.pieces, from, g.out);
          expect(hit.piece.stuff, `${s.toFixed(3)} along the glass and ${y} up`).toBe("metal");
          expect(hit.from).toBeLessThan(0);
          const { at } = hit.piece;
          expect(at[0]).toBeLessThan(FRAME_AT / 2);
          expect(at[1]).toBeGreaterThanOrEqual(-1e-9);
          expect(at[1] + at[3]).toBeLessThanOrEqual(g.high + 1e-9);
        }
      }
    }
  });

  it("shows nobody its inside: whoever looks past its edges meets fronts alone", () => {
    let met = 0;
    for (const g of glasses) {
      const one = plan.rooms[g.room];
      const inside = (p: Triple) => Math.abs(p[0] - one.cx) < one.x / 2 - 0.2 && Math.abs(p[2] - one.cz) < one.z / 2 - 0.2;
      const at = (s: number, y: number, out: number) => [0, 1, 2].map((i) => g.o[i] + g.along[i] * s + g.out[i] * out + (i === 1 ? y : 0)) as Triple;
      const edges = [...g.bars.flatMap(({ at: s, wide }) => [s - wide / 2, s + wide / 2]).filter((s) => s > 0 && s < g.long).map((s) => (off: number) => at(s + off, 1.3, 0)), ...[0, 0.053, g.high - 0.065].map((y) => (off: number) => at(g.long * 0.37, y + off, 0))];
      for (const away of [0.35, 1.3, 3.1])
        for (const aside of [-2.3, -0.9, -0.2, 0.04, 0.3, 1.1, 2.6]) {
          const from = at(g.long / 2 + aside, 1.5, -away);
          if (!inside(from)) continue;
          for (const edge of edges)
            for (let off = -0.0045; off < 0.005; off += 0.0005) {
              const to = edge(off);
              const [hit] = through(frame, from, [to[0] - from[0], to[1] - from[1], to[2] - from[2]]);
              if (!hit) continue;
              met += 1;
              expect(hit.from, `${hit.piece.stuff} is seen from behind, from ${from.map((v) => v.toFixed(2)).join(", ")} towards ${to.map((v) => v.toFixed(4)).join(", ")}`).toBeLessThan(0);
            }
        }
    }
    expect(met).toBeGreaterThan(1000);
  });

  it("leaves no light under it: where it stands on the floor and under the ceiling both are dark", () => {
    const stood = solid.touches.filter((flat) => glasses.some((g) => corners(flat).every((p) => by(g, p))));
    expect(stood.length).toBeGreaterThanOrEqual(2 * glasses.length);
  });
});

describe("the job of a room", () => {
  const shapes = works(6);
  const job = (choices: RoomChoices) => jobOf(shapes, choices);

  it("says nothing of glass, cloth or a garden where there is none, so the light it has stays its own", () => {
    for (const choices of [{ frames: "black", passage: "none" }, { frames: "oak", passage: "slats", garden: false, blinds: "vertical" }] as RoomChoices[]) {
      const made = job(choices);
      // Between oak slats a smoke detector hangs where no lamp of a room is reckoned with (`light-job.test.ts`).
      expect(Object.keys(made).sort()).toEqual([...(choices.passage === "slats" ? ["baked"] : []), "colours", "room"]);
      expect(made.room.stuffs).toEqual(STUFFS.slice(0, 22));
      expect(Object.keys(made.colours)).not.toContain("blind");
    }
    // Narrow panes in the roof are other pieces of the same stuffs, and so another light; a room that never heard of them keeps its own.
    const narrow = job({ passage: "none", roof: "narrow" });
    expect(narrow.room.stuffs).toEqual(STUFFS.slice(0, 22));
    expect(narrow.room.pieces.length).not.toBe(job({ passage: "none" }).room.pieces.length);
    expect(job({ passage: "none", roof: "large" })).toEqual(job({ passage: "none" }));
    // The second room's glass counts only while there is a second room.
    expect(job({ passage: "none", garden2: true, corner2West: true })).toEqual(job({ passage: "none" }));
  });

  it("tells the tracer what lies outside, and what the blinds' cloth lets through", () => {
    const bare = job({ passage: "none", garden: true });
    expect(Object.keys(bare).sort()).toEqual(["colours", "outside", "room"]);
    expect(bare.room.stuffs).toHaveLength(STUFFS.length);
    const hung = job({ passage: "none", garden: true, blinds: "vertical", blindColour: "#ffffff", blindSheer: 1, season: "winter" });
    expect(Object.keys(hung).sort()).toEqual(["colours", "outside", "room", "through"]);
    // Whatever the cloth, it never gives more light than falls on it.
    hung.colours.blind!.forEach((back, i) => expect(back + hung.through!.blind![i]).toBeLessThan(1));
    // Snow throws more light back than a lawn.
    expect(Math.max(...hung.outside!.map((row) => row[1]))).toBeGreaterThan(1.5 * Math.max(...bare.outside!.map((row) => row[1])));
    // No blinds without a window to hang them at.
    expect(job({ passage: "none", cornerWest: true, blinds: "vertical" }).through).toBeUndefined();
  });
});

