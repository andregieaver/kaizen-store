import { describe, expect, it } from "vitest";

import { hungSize, roomChoices } from "../showroom";
import type { ShowroomLook } from "../showroom-choices";
import { jobOf } from "./light-job";
import { glazingOf, hangingOf, hungWorks, measuresOf, openingOptions } from "./opening";
import type { RoomChoices } from "./options";
import { cameraFor, ownNumber, photoLook } from "./photo-look";

/**
 * How large a work hangs whose size nobody gave (D1080): all of them at one size that suits the walls, which the room and the tracer both ask
 * `hungWorks()` for; and a work with a size of its own, or one the owner sized or hung, is never touched.
 */

const comes = (n: number, aspect: number, sideCm?: number) => Array.from({ length: n }, () => hungSize(null, aspect, sideCm));
const hang = (works: ReturnType<typeof comes>, look?: ShowroomLook, more: RoomChoices = {}) => {
  const options = openingOptions({ works, options: { ...roomChoices(look, works.length), ...more } });
  const { shown, items } = hungWorks(works, options);
  return { shown, sides: shown.map(({ width, height }) => Math.max(width, height)), across: hangingOf(items, options, glazingOf(options)).rooms[0].x };
};

describe("works nobody gave a size", () => {
  it("hang 1.1 m large while they are few, and as they come on full walls", () => {
    for (const aspect of [2 / 3, 0.8, 1, 1.5])
      for (const n of [1, 2, 5, 8, 10]) for (const side of hang(comes(n, aspect)).sides) expect([aspect, n, side]).toEqual([aspect, n, expect.closeTo(1.1, 6)]);
    expect(new Set(hang(comes(30, 1)).sides)).toEqual(new Set([0.7]));
    expect(new Set(hang(comes(14, 2 / 3)).sides).size).toBe(1);
    expect(hang(comes(14, 2 / 3)).sides[0]).toBeCloseTo(0.95);
  });

  it("never make the rooms larger than the works as they come would", () => {
    for (const look of [undefined, { passage: "none" }, { garden: true }, { frames: "white" }] satisfies (ShowroomLook | undefined)[])
      for (const aspect of [2 / 3, 1, 1.8])
        for (let n = 1; n <= 30; n += 1) {
          const { across, sides } = hang(comes(n, aspect), look);
          expect(across).toBeLessThanOrEqual(hang(comes(n, aspect, 70), look).across);
          expect(sides[0]).toBeGreaterThanOrEqual(0.7);
        }
  });

  it("keep their shape, and leave a work with a size as it is", () => {
    const own = hungSize({ widthCm: 40, heightCm: 50 }, 0.8);
    const { shown } = hang([own, ...comes(2, 2 / 3)]);
    expect(shown[0]).toMatchObject(own);
    for (const work of shown.slice(1)) expect(work.width / work.height).toBeCloseTo(2 / 3);
  });

  it("hang as the owner says once they do: at one size for all, or at the size they had as they were hung by hand", () => {
    expect(hang(comes(2, 1, 50)).sides).toEqual([0.5, 0.5]);
    const pin = { room: 0, wall: "west", s: 0, y: 1.5 } as const;
    expect(hang(comes(2, 1), undefined, { hang: [{ pin }, null], atLeast: 6.5 }).sides).toEqual([0.7, 0.7]);
    expect(hang(comes(2, 1), undefined, { hang: [{ pin, scale: 1.5 }, null], atLeast: 6.5 }).sides).toEqual([0.7 * 1.5, 0.7]);
    expect(hang(comes(2, 1), undefined, { hang: [{ pin }, null], atLeast: 6.5, side: 1.1 }).sides).toEqual([expect.closeTo(1.1, 6), expect.closeTo(1.1, 6)]);
    // Named by a hanging that no work of today is in: still a room that was hung by hand.
    expect(hang(comes(2, 1), undefined, { hang: [null, null], atLeast: 6.5 }).sides).toEqual([0.7, 0.7]);
  });

  it("are traced at the size they hang", () => {
    const larger = comes(2, 1).map(({ width, height }) => ({ width: (width * 1.1) / 0.7, height: (height * 1.1) / 0.7 }));
    const written = (works: readonly { width: number; height: number }[]) => JSON.stringify(jobOf(works, roomChoices({ passage: "black" }, 2)), (_, value) => (ArrayBuffer.isView(value) ? Array.from(value as Float32Array) : value));
    expect(written(comes(2, 1))).toBe(written(larger));
    expect(written(comes(2, 1))).not.toBe(written(comes(2, 1, 70)));
  });
});

describe("how the owner has the works hung (D1080)", () => {
  // The bare wall from each work's frame to the next one's on the same wall, in metres.
  const between = (look: ShowroomLook) => {
    const works = comes(12, 1.5);
    const options = openingOptions({ works, options: roomChoices(look, works.length) });
    const { placements } = hangingOf(hungWorks(works, options).items, options, glazingOf(options));
    return placements.slice(1).flatMap((p, i) => {
      const last = placements[i];
      return p.room === last.room && p.run === last.run ? [Math.abs(p.s - last.s) - (p.w + last.w) / 2] : [];
    });
  };

  it("reaches the walls: in groups neighbours hang close, with bare wall between the groups, and one by one no two do", () => {
    const [groups, even] = [between({ hanging: "groups" }), between({ hanging: "even" })];
    expect(groups.filter((gap) => gap < 0.5).length).toBeGreaterThan(5);
    expect(groups.filter((gap) => gap >= 1.5 - 1e-6).length).toBe(groups.filter((gap) => gap >= 0.5).length);
    expect(Math.min(...even)).toBeGreaterThan(1);
    expect(between({})).toEqual(even);
  });
});

/**
 * A showroom's own numbers say how its floor is laid, where it is worn and how warm its camera leaves the lamplight (D1080). They are kept nowhere, so a room that is saved keeps its look only while
 * they come out the same; and frames that suit each work must not make another room of it.
 */
describe("a showroom's own numbers", () => {
  const works = [[0.5, 0.7], [0.9, 0.6], [1.2, 0.8]].map(([width, height]) => ({ width, height }));
  const numbers = (more: RoomChoices) => {
    const options = openingOptions({ works, options: more });
    const plan = hangingOf(hungWorks(works, options).items, options, glazingOf(options));
    const former = ownNumber([...plan.rooms.flatMap(({ x, z, h }) => [x, z, h]), ...plan.placements.flatMap(({ w, h }) => [w, h])]);
    return { own: ownNumber(measuresOf(plan, works, options)), former, options };
  };
  const wide = { bar: 0.09, depth: 0.05, mat: 0.06, make: "moulded" as const, tone: [0.29, 0.22, 0.14] as [number, number, number], rough: 0.38, sunk: 0.01, lot: 0.4 };

  it("are what they always were with one frame for all", () => {
    for (const frames of ["black", "oak", "white", "canvas"] as const) {
      const { own, former } = numbers({ frames });
      expect(own).toEqual(former);
    }
  });

  it("stay the same with the frames that suit the works, and the camera's white with them, by day and by lamplight", () => {
    const plain = numbers({}), suited = numbers({ workFrames: [wide, "canvas", { ...wide, bar: 0.03 }] });
    // The frames do change how much of the wall is taken: without the rule the numbers would be others.
    expect(suited.options.workFrames).toHaveLength(3);
    expect(suited.options.workFrames).not.toContain(null);
    expect(suited.former).not.toEqual(plain.former);
    expect(suited.own).toEqual(plain.own);
    const white = ({ own, options }: typeof plain, mood: "daylight" | "evening") => cameraFor({ ...options, mood }, photoLook({ ...options, mood }), {}, own[0] / 127.5 - 1).white;
    for (const mood of ["daylight", "evening"] as const) expect(white(suited, mood)).toEqual(white(plain, mood));
  });
});
