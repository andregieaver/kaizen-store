import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { begun, handsFor, kitsOf, programsOf } from "./programs";
import type { Maker } from "./programs";

/** A renderer that makes nothing, but says what a page would have waited for. `tells`: its browser can say when a program is done. */
function card({ tells = true, broken = [] as string[] } = {}) {
  const started: string[] = [];
  const waited: string[] = []; // what was asked of a program that was not done
  const done = new Set<string>();
  const kept = new Map<THREE.Material, { program: string | undefined }>();
  let into: { name: string } | null = null;
  let lost = false;
  const gl = {
    LINK_STATUS: 1, SYNC_GPU_COMMANDS_COMPLETE: 2, SYNC_STATUS: 3, SIGNALED: 4,
    fenceSync: () => started.at(-1),
    flush: () => undefined,
    isContextLost: () => lost,
    deleteSync: () => undefined,
    getSyncParameter: (sync: string) => (done.has(sync) ? 4 : 0),
    getProgramParameter: (name: string) => (asked(name), !broken.includes(name)),
    getProgramInfoLog: (name: string) => `${name} is too long`,
  };
  const asked = (name: string) => void (done.has(name) || waited.push(name));
  const renderer = {
    extensions: { has: () => tells },
    getContext: () => gl,
    getRenderTarget: () => into,
    setRenderTarget: (target: typeof into) => void (into = target),
    properties: { get: (material: THREE.Material) => ({ currentProgram: kept.get(material), programs: new Map([[0, kept.get(material)]]) }) },
    compile: ({ material }: THREE.Mesh) => {
      const name = `${(material as THREE.Material).name}${into ? ` in ${into.name}` : ""}`;
      started.push(name);
      kept.set(material as THREE.Material, { program: name, isReady: () => !tells || done.has(name), getUniforms: () => asked(name), getAttributes: () => asked(name) } as never);
      return new Set([material]);
    },
  } as unknown as Maker & Pick<THREE.WebGLRenderer, "getRenderTarget" | "setRenderTarget">;
  return { renderer, started, waited, kept, /** The browser is done with these. */ finish: async (...names: string[]) => (names.forEach((name) => done.add(name)), vi.advanceTimersByTimeAsync(30)), making: () => started.filter((name) => !done.has(name)), /** The browser takes the graphics card back: it answers nothing any more. */ lose: () => void (lost = true) };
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
    const { renderer, started, waited, finish, making } = card();
    const all = programsOf(renderer, 4).make(named("room", "work", "dull", "letters"));
    expect(started).toEqual(["room", "work"]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(started).toEqual(["room", "work"]);
    await finish("work");
    expect(making()).toEqual(["room", "dull"]);
    await finish("room", "dull");
    await finish("letters");
    expect(await all).toBe(true);
    expect(waited).toEqual([]);
  });

  it("are all begun at once while nobody sees the room yet, where the browser can say which is done", async () => {
    const parts = ["room", "work", "dull", "letters"];
    const { renderer, started, finish } = card();
    let hurries = true;
    const programs = programsOf(renderer, 4, () => hurries);
    const all = programs.make(named(...parts));
    expect(started).toEqual(parts);
    await finish(...parts);
    expect(await all).toBe(true);
    hurries = false;
    void programs.make(named("mirror", "glass", "floor"));
    expect(started.slice(4)).toEqual(["mirror", "glass"]);
    const other = card({ tells: false });
    void programsOf(other.renderer, 4, () => true).make(named(...parts));
    expect(other.started).toEqual(["room"]);
  });

  it("come for the walk first, and for the pictures at rest after it", async () => {
    const { renderer, started, finish } = card();
    const kits = kitsOf(programsOf(renderer, 4), (kind: { LAID: number }, lot) => named(...[["room", "work", "dull"], ["room at rest", "work at rest"]][lot].map((part) => `${part} ${kind.LAID}`)));
    kits.want({ LAID: 0 });
    const [walked, still] = [0, 1].map((lot) => kits.made({ LAID: 0 }, lot));
    const told: string[] = [];
    void walked.then(() => told.push("walked"));
    void still.then(() => told.push("still"));
    for (const name of ["room 0", "work 0", "dull 0"]) await finish(name);
    expect(told).toEqual(["walked"]);
    await finish("room at rest 0", "work at rest 0");
    expect(told).toEqual(["walked", "still"]);
    expect(started).toEqual(["room 0", "work 0", "dull 0", "work at rest 0", "room at rest 0"]);
    // Once made they are not made again.
    expect(await kits.made({ LAID: 0 }, 0)).toBe(true);
    expect(started).toHaveLength(5);
  });

  it("go on when one of them goes wrong or is thrown away: whoever waits is told, and nobody waits for ever", async () => {
    const { renderer, started, finish, kept } = card();
    const { compile } = renderer;
    Object.assign(renderer, { compile: (mesh: THREE.Mesh, ...rest: [THREE.Camera]) => {
      if ((mesh.material as THREE.Material).name === "lost") throw new Error("no graphics card any more");
      return compile.call(renderer, mesh, ...rest);
    } });
    const programs = programsOf(renderer, 4);
    const [thrown, room, lost, dull] = named("thrown", "room", "lost", "dull");
    const [first, second, third, last] = [thrown, room, lost, dull].map((one) => programs.make([one]).catch((error: Error) => error.message));
    kept.get(thrown)!.program = undefined;
    kept.delete(thrown);
    await finish();
    expect(await first).toBe(false);
    await finish("room");
    expect(await second).toBe(true);
    expect(await third).toBe("no graphics card any more");
    await finish("dull");
    expect(await last).toBe(true);
    expect(started).toEqual(["thrown", "room", "dull"]);
  });

  it("are each used once, one after the other, before their lot counts as made", async () => {
    const { renderer, finish } = card();
    const used: string[] = [];
    const use = async (material: THREE.Material) => (await new Promise((go) => setTimeout(go, 1000)), void used.push(material.name));
    const kits = kitsOf(programsOf(renderer, 4), (_: object, lot) => named(`room ${lot}`, `work ${lot}`), use);
    kits.want({});
    let made = false;
    void kits.made({}, 0).then(() => (made = true));
    await finish("room 0", "work 0");
    await vi.advanceTimersByTimeAsync(1000);
    expect([used, made]).toEqual([["room 0"], false]);
    await vi.advanceTimersByTimeAsync(1000);
    expect([used, made]).toEqual([["room 0", "work 0"], true]);
  });

  it("leave the first lot a maker for its first uses: of the next lot one alone is begun beside them, and of the one after it none", async () => {
    const { renderer, started, finish } = card();
    const use = async () => void (await new Promise((go) => setTimeout(go, 1000)));
    const kits = kitsOf(programsOf(renderer, 4), (_: object, lot) => named(`room ${lot}`, `work ${lot}`, `dull ${lot}`), use);
    kits.want({});
    for (const lot of [0, 1, 2]) void kits.made({}, lot);
    await finish("room 0", "work 0", "dull 0");
    await vi.advanceTimersByTimeAsync(2000);
    expect(started.slice(3)).toEqual(["dull 1"]);
    await vi.advanceTimersByTimeAsync(1500);
    expect(started.slice(3)).toEqual(["dull 1", "room 1"]);
    await finish("dull 1", "room 1");
    expect(started.slice(5)).toEqual(["work 1", "room 2"]);
  });

  it("are made for the last of several wishes alone", async () => {
    const { renderer, started, finish } = card();
    const kits = kitsOf(programsOf(renderer, 4), ({ LAID }: { LAID: number }) => named(...["room", "work", "dull"].map((part) => `${part} ${LAID}`)));
    kits.want({ LAID: 0 });
    const first = kits.made({ LAID: 0 }, 0);
    kits.want({ LAID: 1 });
    const second = kits.made({ LAID: 1 }, 0);
    await finish("room 0", "work 0");
    expect(await first).toBe(false);
    await finish("room 1", "work 1");
    await finish("dull 1");
    expect(await second).toBe(true);
    expect(started).toEqual(["room 0", "work 0", "room 1", "work 1", "dull 1"]);
    // Whoever changes back asks for the first again.
    kits.want({ LAID: 0 });
    const again = kits.made({ LAID: 0 }, 0);
    await finish("dull 0");
    await finish("dull 0");
    expect(await again).toBe(true);
  });

  it("are asked for anew where the first of three wishes comes back before the last of its programs is done", async () => {
    const { renderer, started, finish } = card();
    const kits = kitsOf(programsOf(renderer, 4), ({ LAID }: { LAID: number }) => named(...["room", "work", "dull"].map((part) => `${part} ${LAID}`)));
    const wish = (LAID: number) => (kits.want({ LAID }), kits.made({ LAID }, 0));
    const first = wish(0);
    const second = wish(1);
    // One of the first floor's is done while the second is wanted: its third is refused, though its second is still in the making.
    await finish("room 0");
    expect(await first).toBe(false);
    expect([kits.wants({ LAID: 0 }), kits.wants({ LAID: 1 })]).toEqual([false, true]);
    const third = wish(0);
    await finish("work 0", "room 1");
    expect(await second).toBe(false);
    await finish("dull 0");
    expect(await third).toBe(true);
    expect(started).not.toContain("dull 1");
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

  it("of the ordinary look are begun all at once, on the screen and in the mirrors' pictures, before anything is drawn with them", async () => {
    for (const tells of [true, false]) {
      const { renderer, started, waited, kept, finish } = card({ tells, broken: ["wall"] });
      const [wall, floor, lamp] = named("wall", "floor", "lamp").map((material) => new THREE.Mesh(undefined, material));
      const picture = { name: "the mirror" } as unknown as THREE.WebGLRenderTarget;
      const said = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const there = begun(renderer, new THREE.Camera(), [{ thing: wall, place: wall, into: null }, { thing: floor, place: floor, into: picture }, { thing: lamp, place: lamp, into: null }]);
      expect(started).toEqual(["wall", "floor in the mirror", "lamp"]);
      expect(renderer.getRenderTarget()).toBeNull();
      expect(there()).toBe(false);
      // What was thrown away meanwhile holds nobody up.
      kept.get(lamp.material as THREE.Material)!.program = undefined;
      await finish("wall", "floor in the mirror", ...(tells ? [] : ["lamp"]));
      expect(there()).toBe(true);
      expect(waited).toEqual([]);
      // What the card has no program for is said once and drawn no more; the rest of the room is.
      const seen = [wall, floor, lamp].map((thing) => (thing.material as THREE.Material).visible);
      expect(seen).toEqual([false, true, true]);
      expect(begun(renderer, new THREE.Camera(), [{ thing: wall, place: wall, into: null }])()).toBe(true);
      expect(said.mock.calls.flat()).toEqual([expect.stringContaining("wall is too long")]);
      said.mockRestore();
    }
  });

  it("are not waited for once the browser has taken the graphics card back", async () => {
    for (const tells of [true, false]) {
      const { renderer, lose } = card({ tells, broken: ["wall"] });
      const said = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const [wall] = named("wall").map((material) => new THREE.Mesh(undefined, material));
      const there = begun(renderer, new THREE.Camera(), [{ thing: wall, place: wall, into: null }]);
      expect(there()).toBe(false);
      lose();
      expect(there()).toBe(true);
      expect(said).not.toHaveBeenCalled();
      said.mockRestore();
    }
  });

  it("come one by one, with time for a picture in between, in a browser that cannot say when one is done", async () => {
    const { renderer, started, waited, finish } = card({ tells: false });
    const all = programsOf(renderer, 16).make(named("room", "work"));
    await vi.advanceTimersByTimeAsync(5000);
    expect(started).toEqual(["room"]);
    await finish("room");
    expect(started).toEqual(["room"]);
    await vi.advanceTimersByTimeAsync(150);
    expect(started).toEqual(["room", "work"]);
    await finish("work");
    expect(await all).toBe(true);
    expect(waited).toEqual([]);
  });
});
