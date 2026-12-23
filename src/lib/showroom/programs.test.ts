import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { handsFor, kitsOf, programsOf } from "./programs";
import type { Maker } from "./programs";

/** A renderer that makes nothing, but says what a page would have waited for. `tells`: its browser can say when a program is done. */
function card({ tells = true, broken = [] as string[] } = {}) {
  const begun: string[] = [];
  const waited: string[] = []; // what was asked of a program that was not done
  const done = new Set<string>();
  const kept = new Map<THREE.Material, unknown>();
  const gl = {
    LINK_STATUS: 1, SYNC_GPU_COMMANDS_COMPLETE: 2, SYNC_STATUS: 3, SIGNALED: 4,
    fenceSync: () => begun.at(-1),
    flush: () => undefined,
    deleteSync: () => undefined,
    getSyncParameter: (sync: string) => (done.has(sync) ? 4 : 0),
    getProgramParameter: (name: string) => (asked(name), !broken.includes(name)),
    getProgramInfoLog: (name: string) => `${name} is too long`,
  };
  const asked = (name: string) => void (done.has(name) || waited.push(name));
  const renderer = {
    extensions: { has: () => tells },
    getContext: () => gl,
    properties: { get: (material: THREE.Material) => ({ currentProgram: kept.get(material) }) },
    compile: ({ material }: THREE.Mesh) => {
      const { name } = material as THREE.Material;
      begun.push(name);
      kept.set(material as THREE.Material, { program: name, isReady: () => !tells || done.has(name), getUniforms: () => asked(name), getAttributes: () => asked(name) });
    },
  } as unknown as Maker;
  return { renderer, begun, waited, /** The browser is done with these. */ finish: async (...names: string[]) => (names.forEach((name) => done.add(name)), vi.advanceTimersByTimeAsync(30)), making: () => begun.filter((name) => !done.has(name)) };
}
const named = (...names: string[]) => names.map((name) => Object.assign(new THREE.Material(), { name }));

describe("the graphics card's programs, made beside the page", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("leave one of the browser's makers free for what the room needs at once", () => {
    // It has one fewer than the computer has processors, and three at least.
    for (const processors of [2, 4, 6, 8, 16]) expect(handsFor(processors)).toBeLessThan(Math.max(3, processors - 1));
    expect([2, 4, 8, 32].map(handsFor)).toEqual([2, 2, 4, 4]);
  });

  it("are begun in order, two at a time on four processors, and nothing is asked of one that is not done", async () => {
    const { renderer, begun, waited, finish, making } = card();
    const all = programsOf(renderer, 4).make(named("room", "work", "dull", "letters"));
    expect(begun).toEqual(["room", "work"]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(begun).toEqual(["room", "work"]);
    await finish("work");
    expect(making()).toEqual(["room", "dull"]);
    await finish("room", "dull");
    await finish("letters");
    expect(await all).toBe(true);
    expect(waited).toEqual([]);
  });

  it("come for the walk first, and for the pictures at rest after it", async () => {
    const { renderer, begun, finish } = card();
    const kits = kitsOf(programsOf(renderer, 4), (kind: { LAID: number }, still) => named(...(still ? ["room at rest", "work at rest"] : ["room", "work", "dull"]).map((part) => `${part} ${kind.LAID}`)));
    kits.want({ LAID: 0 });
    const [walked, still] = [kits.made({ LAID: 0 }, false), kits.made({ LAID: 0 }, true)];
    const told: string[] = [];
    void walked.then(() => told.push("walked"));
    void still.then(() => told.push("still"));
    for (const name of ["room 0", "work 0", "dull 0"]) await finish(name);
    expect(told).toEqual(["walked"]);
    await finish("room at rest 0", "work at rest 0");
    expect(told).toEqual(["walked", "still"]);
    expect(begun).toEqual(["room 0", "work 0", "dull 0", "room at rest 0", "work at rest 0"]);
    // Once made they are not made again.
    expect(await kits.made({ LAID: 0 }, false)).toBe(true);
    expect(begun).toHaveLength(5);
  });

  it("are made for the last of several wishes alone", async () => {
    const { renderer, begun, finish } = card();
    const kits = kitsOf(programsOf(renderer, 4), ({ LAID }: { LAID: number }) => named(...["room", "work", "dull"].map((part) => `${part} ${LAID}`)));
    kits.want({ LAID: 0 });
    const first = kits.made({ LAID: 0 }, false);
    kits.want({ LAID: 1 });
    const second = kits.made({ LAID: 1 }, false);
    await finish("room 0", "work 0");
    expect(await first).toBe(false);
    await finish("room 1", "work 1");
    await finish("dull 1");
    expect(await second).toBe(true);
    expect(begun).toEqual(["room 0", "work 0", "room 1", "work 1", "dull 1"]);
    // Whoever changes back asks for the first again.
    kits.want({ LAID: 0 });
    const again = kits.made({ LAID: 0 }, false);
    await finish("dull 0");
    await finish("dull 0");
    expect(await again).toBe(true);
  });

  it("say so where the card cannot have one, and end quietly where the room is closed", async () => {
    const { renderer, finish } = card({ broken: ["room"] });
    const programs = programsOf(renderer, 4);
    const failed = expect(programs.make(named("room"))).rejects.toThrow("room is too long");
    await finish("room");
    await failed;
    const rest = programs.make(named("work", "dull", "letters"));
    programs.dispose();
    expect(await rest).toBe(false);
    expect(await programs.make(named("late"))).toBe(false);
  });

  it("come one by one, with time for a picture in between, in a browser that cannot say when one is done", async () => {
    const { renderer, begun, waited, finish } = card({ tells: false });
    const all = programsOf(renderer, 16).make(named("room", "work"));
    await vi.advanceTimersByTimeAsync(5000);
    expect(begun).toEqual(["room"]);
    await finish("room");
    expect(begun).toEqual(["room"]);
    await vi.advanceTimersByTimeAsync(150);
    expect(begun).toEqual(["room", "work"]);
    await finish("work");
    expect(await all).toBe(true);
    expect(waited).toEqual([]);
  });
});
