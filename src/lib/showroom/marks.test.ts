import { describe, expect, it } from "vitest";

import { FRAMES, outerSize, planHanging } from "./hanging";
import { frontOf, looseOf, MARK_KINDS, MARKS, markNumbers, marksOf, platesAmong } from "./marks";
import { PLAQUE, plaquePlace, PROUD } from "./options";
import { PHOTO_FRAGMENT } from "./photo-shaders";
import { CARD, DOOR_TOP, LEAF, leafOf, SKIRT, solidRoom } from "./solid";

/** What was mended on a gallery's walls (D1080): a place gone over again beside a work is a sign of life, one behind its plaque a fault. */

const SIZES: readonly [number, number][] = [[0.5, 0.75], [0.4, 0.6], [1.2, 0.8], [0.9, 0.9], [0.3, 0.4]];
const planOf = (count: number, rooms: 1 | 2) => planHanging(Array.from({ length: count }, (_, i) => outerSize(SIZES[i % 5][0], SIZES[i % 5][1], FRAMES.black)), { rooms });

const sheetsOf = (plan: ReturnType<typeof planOf>) => solidRoom(plan, plan.placements.map(() => ({ width: 0.5, height: 0.75, bare: false })), { frames: "black", passage: "black", plaques: "beside" }).sheets;

describe("what was mended on the walls", () => {
  it.each([[4, 1, "beside"], [10, 1, "below"], [14, 2, "beside"], [30, 2, "below"]] as const)("leaves %i works in %i rooms alone, their plaques %s them, the door and the way through", (count, rooms, plaques) => {
    const plan = planOf(count, rooms);
    for (const own of [[3, 250], [17, 91], [200, 0]] as const) {
      const marks = marksOf(plan, plaques, own);
      expect(marks.length).toBeGreaterThan(rooms * 4);
      expect(marks.length).toBeLessThanOrEqual(MARKS);
      const leaf = leafOf(plan, plaques);
      for (const { wall, s, y, kind, lot } of marks) {
        const [a, b] = MARK_KINDS[kind].half;
        expect(s - a).toBeGreaterThan(0.3);
        expect(s + a).toBeLessThan(wall.length - 0.3);
        expect(y - b).toBeGreaterThan(0.2);
        expect(lot > 0 && lot < 1).toBe(true);
        const clear = (x: number, high: number, w: number, h: number) => Math.abs(x - s) > a + w / 2 || Math.abs(high - y) > b + h / 2;
        for (const p of plan.placements.filter((one) => one.nx === wall.nx && one.nz === wall.nz && Math.abs((one.x - wall.ox) * wall.nx + (one.z - wall.oz) * wall.nz) < 0.1)) {
          const along = (p.x - wall.ox) * wall.dx + (p.z - wall.oz) * wall.dz;
          const label = plaquePlace(plaques, p.w, p.h, p.y, CARD.high);
          expect(clear(along, p.y, p.w, p.h)).toBe(true);
          expect(clear(along + label.x, p.y + label.y, PLAQUE.wide, CARD.high)).toBe(true);
        }
        if (leaf?.wall.ox === wall.ox && leaf.wall.oz === wall.oz && leaf.wall.name === wall.name) expect(clear(leaf.at, DOOR_TOP / 2, LEAF.wide + 2 * LEAF.frame, DOOR_TOP)).toBe(true);
        const { passage } = plan;
        if (passage && wall.dz === 0 && [passage.south, passage.north].some((z) => Math.abs(z - wall.oz) < 1e-6)) expect(clear(wall.length / 2, passage.h / 2, passage.x, passage.h)).toBe(true);
      }
    }
  });

  it("is on every bare stretch of three metres or so, differs from showroom to showroom and stays the same in one", () => {
    const plan = planOf(4, 1);
    const marks = marksOf(plan, "beside", [17, 91]);
    const [room] = plan.rooms;
    expect(marks.length).toBeGreaterThan((2 * (room.x + room.z)) / 3.2);
    expect(marksOf(plan, "beside", [17, 91])).toEqual(marks);
    expect(marksOf(plan, "beside", [18, 91])).not.toEqual(marks);
    expect(new Set(marks.map(({ kind }) => kind)).size).toBeGreaterThan(1);
  });

  it("is beside a work more often than not, no lower than its foot and hardly higher than its top: there the last ones hung", () => {
    let [all, beside] = [0, 0];
    for (const [count, rooms] of [[6, 1], [10, 1], [14, 2]] as const) {
      const plan = planOf(count, rooms);
      for (let own = 0; own < 40; own += 1) {
        for (const { wall, s, y, kind } of marksOf(plan, "beside", [own, 91])) {
          const works = plan.placements.filter((one) => one.nx === wall.nx && one.nz === wall.nz && Math.abs((one.x - wall.ox) * wall.nx + (one.z - wall.oz) * wall.nz) < 0.1);
          if (!works.length) continue;
          all += 1;
          if (works.some((p) => Math.abs((p.x - wall.ox) * wall.dx + (p.z - wall.oz) * wall.dz - s) < p.w / 2 + MARK_KINDS[kind].half[0] + 0.55 && y > p.y - 0.6 * p.h && y < p.y + 0.9 * p.h)) beside += 1;
        }
      }
    }
    expect(all).toBeGreaterThan(500);
    expect(beside / all).toBeGreaterThan(0.5);
    expect(beside / all).toBeLessThan(0.9);
  });

  it("leaves grey round every switch, right behind its plate, and mends nothing close by", () => {
    const plan = planOf(14, 2);
    const switches = platesAmong(sheetsOf(plan), "switch");
    expect(switches.length).toBeGreaterThan(0);
    const marks = marksOf(plan, "beside", [17, 91], switches);
    const touched = marks.filter(({ kind }) => MARK_KINDS[kind].name === "touched");
    expect(touched).toHaveLength(switches.length);
    touched.forEach((one) => {
      const place = [one.wall.ox + one.s * one.wall.dx, one.y, one.wall.oz + one.s * one.wall.dz];
      expect(Math.min(...switches.map((at) => Math.hypot(...at.map((x, i) => x - place[i]))))).toBeLessThan(0.02);
      for (const other of marks) if (other !== one && other.wall === one.wall) expect(Math.hypot(other.s - one.s, other.y - one.y)).toBeGreaterThan(0.5);
    });
    expect(marksOf(plan, "beside", [17, 91]).some(({ kind }) => MARK_KINDS[kind].name === "touched")).toBe(false);
  });

  it("rubs a painted passage at the height of an elbow, on both of its sides, and none that is lined", () => {
    const plan = planOf(14, 2);
    const { x, south, north } = plan.passage!;
    for (const own of [[3, 250], [18, 91], [200, 0]] as const) {
      const within = (painted: boolean) => {
        const marks = marksOf(plan, "beside", own, [], painted);
        expect(marks.length).toBeLessThanOrEqual(MARKS);
        return markNumbers(marks).filter(([, , z]) => z < south && z > north);
      };
      const rubs = within(true);
      expect(rubs).toHaveLength(3);
      expect(new Set(rubs.map(([at]) => Math.sign(at))).size).toBe(2);
      for (const [at, y, z, kind] of rubs) {
        expect(Math.abs(at)).toBeCloseTo(x / 2 - PROUD, 9);
        expect(MARK_KINDS[Math.floor(kind)].name).toBe("rubbed");
        expect(y > 0.95 && y < 1.2 && z < south - 0.4 && z > north + 0.4).toBe(true);
      }
      expect(within(false)).toHaveLength(0);
    }
  });

  it("shows in one to three places of a room, two or three as a rule: no more were done with another roller", () => {
    let [rooms, two] = [0, 0];
    for (let own = 0; own < 40; own += 1) {
      const plan = planOf(14, 2);
      const seen = marksOf(plan, "beside", [own, 7 * own]).filter(({ kind }) => MARK_KINDS[kind].name === "odd");
      for (const room of plan.rooms) {
        const here = seen.filter(({ wall, s }) => Math.abs(wall.oz + s * wall.dz - room.cz) <= room.z / 2 + 1e-6).length;
        expect(here).toBeGreaterThan(0);
        expect(here).toBeLessThan(4);
        rooms += 1;
        if (here > 1) two += 1;
      }
    }
    expect(two / rooms).toBeGreaterThan(0.8);
  });

  it("is told the shader as places on the walls, and what is not there far off", () => {
    const plan = planOf(4, 1);
    const marks = marksOf(plan, "beside", [17, 91]);
    const told = markNumbers(marks);
    expect(told).toHaveLength(MARKS + 2);
    const [room] = plan.rooms;
    told.forEach(([x, y, z, w], i) => {
      if (i >= marks.length) return expect(Math.hypot(x, z)).toBeGreaterThan(1000);
      expect(Math.min(Math.abs(Math.abs(x - room.cx) - room.x / 2), Math.abs(Math.abs(z - room.cz) - room.z / 2))).toBeLessThan(1e-9);
      expect(y).toBe(marks[i].y);
      expect(Math.floor(w)).toBe(marks[i].kind);
    });
  });
});

describe("what somebody ran up a wall after the painters", () => {
  it.each([[4, 1, "beside"], [10, 1, "below"], [14, 2, "beside"], [30, 2, "below"]] as const)("is one thing in a room, near a corner and clear of all of %i works in %i rooms, their plaques %s them, the door and the way through", (count, rooms, plaques) => {
    const plan = planOf(count, rooms);
    const sockets = platesAmong(sheetsOf(plan), "socket");
    expect(sockets.length).toBeGreaterThan(0);
    const leaf = leafOf(plan, plaques);
    for (const own of [[3, 250], [17, 91], [200, 0], [41, 41]] as const) {
      const loose = looseOf(plan, plaques, own, sockets);
      expect(loose).toHaveLength(rooms);
      const marks = marksOf(plan, plaques, own, [], false, loose);
      expect(marks.length).toBeLessThanOrEqual(MARKS);
      loose.forEach((one, i) => {
        const { wall, s, y } = one!;
        const [x, z] = [wall.ox + s * wall.dx, wall.oz + s * wall.dz];
        expect(Math.min(s, wall.length - s)).toBeLessThan(1);
        expect(Math.min(s, wall.length - s)).toBeGreaterThan(0.1);
        // Up from a socket's upper edge, or from the skirting.
        if (y > SKIRT.high) expect(sockets.some(([a, b, c]) => Math.hypot(a - x, c - z) < 0.02 && y - b > 0.03 && y - b < 0.05)).toBe(true);
        else expect(y).toBe(SKIRT.high);
        for (const p of plan.placements.filter((each) => each.room === i && each.nx === wall.nx && each.nz === wall.nz)) {
          const along = (p.x - wall.ox) * wall.dx + (p.z - wall.oz) * wall.dz;
          expect(Math.abs(along - s)).toBeGreaterThan(p.w / 2 + 0.1);
          expect(Math.abs(along + plaquePlace(plaques, p.w, p.h, p.y, CARD.high).x - s)).toBeGreaterThan(PLAQUE.wide / 2 + 0.1);
        }
        if (i === 0 && leaf?.wall.name === wall.name) expect(Math.abs(leaf.at - s)).toBeGreaterThan(LEAF.wide / 2 + LEAF.frame + 0.1);
        for (const mark of marks) if (mark.wall.name === wall.name && mark.wall.oz === wall.oz && mark.wall.ox === wall.ox) expect(Math.abs(mark.s - s)).toBeGreaterThan(MARK_KINDS[mark.kind].half[0]);
        const told = markNumbers(marks, loose)[MARKS + i];
        expect(told).toEqual([x, y, z, one!.kind + one!.lot]);
      });
    }
  });

  // The plan itself hangs nothing near a corner, so the rooms above ask none of this.
  it("keeps off what somebody hung beside a corner and off all glass, with sockets and without, and so does what was mended", () => {
    const work = outerSize(0.5, 0.6, FRAMES.black);
    const byHand = (["west", "north", "east"] as const).flatMap((wall) => [-9, 9].map((s) => ({ ...work, pin: { room: 0 as const, wall, s, y: 1.5 } })));
    const glass = { garden: true, corners: { west: true, east: true } };
    const [one, two] = [planHanging(Array.from({ length: 6 }, () => work), glass), planHanging(Array.from({ length: 14 }, () => work), { ...glass, second: glass, rooms: 2 })];
    expect([one, two].map(({ windows, corners }) => [windows.length, corners.length])).toEqual([[1, 2], [2, 4]]);
    let seen = 0;
    for (const plan of [planHanging(byHand), one, two]) {
      for (const sockets of [platesAmong(sheetsOf(plan), "socket"), []]) {
        for (let i = 0; i < 12; i += 1) {
          const loose = looseOf(plan, "beside", [i, 91], sockets);
          const marks = marksOf(plan, "beside", [i, 91], [], false, loose);
          for (const [{ wall, s, y }, a, b] of [...loose.flatMap((each) => (each ? [[each, 0.1, 9] as const] : [])), ...marks.map((each) => [each, ...MARK_KINDS[each.kind].half] as const)]) {
            const [x, z] = [wall.ox + s * wall.dx, wall.oz + s * wall.dz];
            const hung = plan.placements.filter((p) => p.nx === wall.nx && p.nz === wall.nz && Math.abs((p.x - wall.ox) * wall.nx + (p.z - wall.oz) * wall.nz) < 0.1);
            for (const p of hung) expect(Math.abs(p.nx ? p.z - z : p.x - x) > p.w / 2 + a || Math.abs(p.y - y) > p.h / 2 + b).toBe(true);
            if (plan.windows.length) expect(wall.name).not.toBe("east");
            for (const corner of plan.corners) expect(Math.hypot(x - corner.x, z - corner.z)).toBeGreaterThan(corner.wide);
            seen += 1;
          }
        }
      }
    }
    expect(seen).toBeGreaterThan(400);
  });

  it("is on a wall a visitor faces as they come in, where one of those has a place for it", () => {
    for (const [count, rooms] of [[2, 2], [4, 1], [6, 2]] as const) {
      const plan = planOf(count, rooms), front = frontOf(plan);
      expect(front.walls.length).toBeGreaterThan(0);
      for (const own of [[3, 250], [17, 91], [200, 0], [41, 41]] as const) expect(front.walls).toContain(looseOf(plan, "beside", own, platesAmong(sheetsOf(plan), "socket"))[front.room]!.wall.name);
    }
  });

  it("is a duct in one showroom and a cable in the next, and always a duct over a floor that mirrors, which is too soft to show a cable", () => {
    const plan = planOf(6, 1);
    const kinds = (mirrored: boolean) => Array.from({ length: 40 }, (_, i) => looseOf(plan, "beside", [i, 91], [], mirrored)[0]!.kind);
    const cables = kinds(false).filter((kind) => kind === 1).length;
    expect(cables).toBeGreaterThan(8);
    expect(cables).toBeLessThan(32);
    expect(new Set(kinds(true))).toEqual(new Set([0]));
    expect(looseOf(plan, "beside", [17, 91])).toEqual(looseOf(plan, "beside", [17, 91]));
  });

  it("is painted over with the wall, and nothing of it is much more than a tenth darker than that: a dark line from across the room is taken for a crack", () => {
    const loose = /void loose\([\s\S]+?\n\}/.exec(PHOTO_FRAGMENT)![0];
    expect(loose).not.toMatch(/vec3\(0/);
    // The wall as it is seen there, and not its colour as the owner chose it: dark paint is told darker than that, and the cable would run up it as a pale line.
    expect(loose).not.toMatch(/uTone/);
    const [beside, lean] = [/s\.tone \*= 1\.0 - ([\d.]+) \* \(1\.0 - much\) \* exp/, /s\.n \+= ([\d.]+) \* sign\(aside\)/].map((words) => Number(words.exec(loose)![1]));
    expect(beside).toBeLessThan(0.12);
    // Its flank leans away from the middle of the room, where the light is (`comes`): so much for each metre to there.
    const towards = Number(/return vec3\(0\.0, 0\.95, 0\.0\) \+ ([\d.]+) \* \(aside/.exec(PHOTO_FRAGMENT)![1]);
    for (const metres of [2, 3.5, 6]) expect((1 - lean * towards * metres) / Math.hypot(1, lean), `${metres} m from the middle`).toBeGreaterThan(0.88);
  });

  it("is not there where every wall is full", () => {
    const told = markNumbers([], [null]);
    expect(told).toHaveLength(MARKS + 2);
    for (const [x, , z] of told) expect(Math.hypot(x, z)).toBeGreaterThan(1000);
  });
});
