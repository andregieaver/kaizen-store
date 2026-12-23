import type * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LightState } from "./options";
import type { PhotoHost } from "./photo-room";

// What is decided here is tested, not what is drawn: the look itself and the room's solid things are stood in for.
const looks = vi.hoisted(() => ({ made: [] as { mirrored: number }[] }));
vi.mock("./solid", () => ({ solidRoom: () => ({ works: [] }) }));
vi.mock("./light-map", () => ({ litRoom: (things: unknown) => things }));
vi.mock("./photo-look", () => ({ glazed: () => false }));
vi.mock("./textures", () => ({ plaques: () => ({ canvas: null, cells: [] }), printed: () => 1 }));
vi.mock("./photo", () => ({
  createPhoto: () => {
    const state = { mirrored: 0 };
    looks.made.push(state);
    return { ready: Promise.resolve(), fits: () => true, state: () => state, ...Object.fromEntries(["wear", "paint", "build", "dispose", "picture", "tried"].map((name) => [name, () => undefined])) };
  },
}));

/** A page that has opened a room with a light. */
async function opened() {
  vi.resetModules(); // what a page finds out about its device it keeps
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  vi.stubGlobal("document", { baseURI: "https://shop.example/" });
  // The look's own code comes beside the light's note. Asked for twice at once, a module would not be stood in for.
  vi.stubGlobal("fetch", async () => (await vi.dynamicImportSettled(), { ok: true, json: async () => ({}) }));
  const { photoRoom } = await import("./photo-room");
  const told: LightState[] = [];
  const room = {
    ring: {}, options: { quality: "auto" }, first: Promise.resolve(), parts: () => ({ shown: [], ink: {} }), pictures: new Map(),
    changed: () => undefined, turning: () => undefined, turned: () => undefined, settled: () => undefined, walks: () => true, told: (state: LightState) => told.push(state),
  } as unknown as PhotoHost;
  const photo = photoRoom({} as THREE.WebGLRenderer, room);
  photo.light("/light/1");
  await vi.waitFor(() => expect(told.at(-1)).toBe("on"));
  return photo;
}

describe("how long a device takes over the photoreal look", () => {
  beforeEach(() => void (looks.made = []));
  afterEach(() => void vi.unstubAllGlobals());

  it("is asked again once all is in it that the room mirrors, and for the next light as well", async () => {
    const photo = await opened();
    photo.timed(); // as the look comes on, without what the room mirrors
    expect(photo.untimed()).toBe(false);
    looks.made[0].mirrored = 0.6;
    expect(photo.untimed()).toBe(false);
    looks.made[0].mirrored = 1;
    expect(photo.untimed()).toBe(true);
    photo.timed();
    expect(photo.untimed()).toBe(false);
    photo.light("/light/2");
    await vi.waitFor(() => expect(looks.made).toHaveLength(2));
    await vi.waitFor(() => expect(photo.state()).toBe(looks.made[1]));
    expect(photo.untimed()).toBe(false);
    looks.made[1].mirrored = 1;
    expect(photo.untimed()).toBe(true);
  });

  it("is asked once where the look waited for its mirrors", async () => {
    const photo = await opened();
    looks.made[0].mirrored = 1;
    photo.timed();
    expect(photo.untimed()).toBe(false);
  });
});
