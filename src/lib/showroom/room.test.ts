import type * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { roomHanging } from "../showroom";
import { hangingOf } from "../showroom-arrange";
import { arrival, leafOf, lookFrom } from "./arrival";
import { ordinaryArrival } from "./arrival-ordinary";
import { HANGING, lensFor } from "./hanging";
import type { Room, SafeArea } from "./options";
import { plaques } from "./textures";

// Where a visitor stands and looks is tested, not what is drawn: the graphics card, the browser's pens and the photoreal look, which has the room here, are stood in for.
const { anything } = vi.hoisted(() => {
  /** Something to draw with: whatever is asked of it, it gives more of the same, and a one where a number is wanted. */
  const anything: object = new Proxy(function () {}, {
    get: (_, key) => (key === Symbol.toPrimitive ? () => 1 : key === Symbol.iterator ? function* () {} : key === "then" ? undefined : anything),
    set: () => true,
    apply: () => anything,
    construct: () => anything,
  });
  return { anything };
});
vi.mock("three", async (load) => ({ ...(await load<typeof THREE>()), WebGLRenderer: anything, PMREMGenerator: anything }));
vi.mock("./textures", { spy: true });
vi.mock("./photo-room", () => ({
  PHOTO_WAIT: 0,
  photoRoom: () => ({ ...Object.fromEntries(["leads", "led", "due", "comes", "awaited", "making", "untimed", "still", "rest", "move", "over", "enough", "lives", "wait", "hung", "light", "changed", "dirty", "state", "dispose"].map((name) => [name, () => 0])), on: () => true, aside: () => true }),
}));

let now = 0;
let frames: ((at: number) => void)[] = [];
/** So many milliseconds go by, in pictures. */
const wait = (ms: number) => {
  for (const until = now + ms; now < until; ) {
    now += 10;
    for (const frame of frames.splice(0)) frame(now);
  }
};
let page = { width: 0, height: 0 };
let hears: Record<string, (event: object) => void> = {};
/** A finger comes down on the page there and goes up again. */
const tap = (clientX: number, clientY: number) => ["pointerdown", "pointerup"].forEach((type) => hears[type]({ type, pointerId: 1, clientX, clientY }));
const open: Room[] = [];
/** A room with `count` works on a page of that size; `light`: its owner has the photoreal look on. */
async function opened(width: number, height: number, count = 7, light: string | null = null) {
  [page, hears] = [{ width, height }, {}];
  const { createRoom } = await import("./room");
  const canvas = {
    get clientWidth() { return page.width; },
    get clientHeight() { return page.height; },
    style: {}, addEventListener: (type: string, heard: (event: object) => void) => (hears[type] = heard), removeEventListener: () => undefined, getBoundingClientRect: () => ({ left: 0, top: 0, ...page }),
  };
  const works = Array.from({ length: count }, (_, i) => ({ key: String(i), title: `Work ${i}`, width: 0.6, height: 0.8, sizes: [480], src: () => "", lines: [] }));
  const room = createRoom(canvas as never, { works, name: "A shop", fonts: { display: "serif", body: "serif" }, options: { quality: "high" }, light });
  open.push(room);
  return room;
}
/** What the page leaves free of a wide screen beside the label, and beside an open panel as well; and of a phone, upright and on its side (`report()` in `showroom-room.tsx`). */
const LABEL: SafeArea = { left: 416, right: 28, top: 65, bottom: 28 };
const PANEL: SafeArea = { ...LABEL, right: 392 };
const UPRIGHT: SafeArea = { left: 14, right: 14, top: 65, bottom: 188 };
const LYING: SafeArea = { ...UPRIGHT, bottom: 167 };

/** Where the visitor stands and how they look; and where on the page they see what is straight before their eyes, from its middle. */
function seen(room: Room) {
  const { x, z, yaw, pitch } = room.describe().eye;
  const ahead = room.screenOf({ x: x - Math.sin(yaw) * Math.cos(pitch), y: HANGING.eyeHeight + Math.sin(pitch), z: z - Math.cos(yaw) * Math.cos(pitch) })!;
  return { x, z, yaw, pitch, across: ahead.x - page.width / 2, down: ahead.y - page.height / 2 };
}
/** The place `arrival.ts` finds for that screen in the room as it hangs. */
function best(room: Room, width: number, corner?: boolean, photoreal = false) {
  const { height } = page;
  const on = { width, height, focal: height / (2 * Math.tan((lensFor(page.width, height) * Math.PI) / 360)), corner };
  const { x, z, yaw, pitch } = photoreal ? arrival(room.plan()!, on, undefined, leafOf(room.plan()!, "beside")) : ordinaryArrival(room.plan()!, on, (spot) => spot, "beside");
  return { x: expect.closeTo(x, 6), z: expect.closeTo(z, 6), yaw: expect.closeTo(yaw, 6), pitch: expect.closeTo(pitch, 6) };
}

beforeEach(() => {
  [now, frames] = [1000, []];
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (frame: (at: number) => void) => frames.push(frame));
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  vi.stubGlobal("window", { setTimeout: () => 0, devicePixelRatio: 1 });
  vi.stubGlobal("document", anything);
  vi.stubGlobal("Image", class { decode = () => new Promise(() => undefined); }); // a picture that never comes
});
afterEach(() => {
  for (const room of open.splice(0)) room.dispose();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("what an open panel leaves of the page", () => {
  const beside = { across: expect.closeTo(-182, 1), down: expect.closeTo(18.5, 1) };

  it("is what the room stands in the middle of, also where the panel opens while the room is moved clear of the label", async () => {
    const room = await opened(1440, 900);
    const came = seen(room);
    room.setSafeArea(LABEL);
    wait(20);
    room.setSafeArea(PANEL);
    wait(2000);
    expect(seen(room)).toEqual({ ...came, ...beside });
    room.setSafeArea(LABEL);
    wait(2000);
    expect(seen(room)).toEqual({ ...came, ...beside, across: expect.closeTo(0, 1) });
  });

  it("is so for somebody on their way over the floor, who still gets where they were going", async () => {
    const room = await opened(1440, 900);
    room.setSafeArea(LABEL);
    wait(2000);
    const there = { x: 1, z: -1, yaw: 2, pitch: 0 };
    void room.stand(there);
    wait(600);
    expect(seen(room).x).not.toBeCloseTo(there.x, 1);
    room.setSafeArea(PANEL);
    wait(8000);
    expect(seen(room)).toEqual({ x: expect.closeTo(1, 6), z: expect.closeTo(-1, 6), yaw: expect.closeTo(2, 6), pitch: expect.closeTo(0, 6), ...beside });
  });

  it("is so for whoever left with the panel open and comes back: a page that is not shown has no panel, and says so to a room that sleeps", async () => {
    const room = await opened(1440, 900);
    room.setSafeArea(PANEL);
    wait(2000);
    room.setActive(false);
    room.setSafeArea({ left: 28, right: 28, top: 10, bottom: 28 });
    wait(2000);
    room.setActive(true);
    room.setSafeArea(PANEL);
    wait(2000);
    expect(seen(room)).toMatchObject(beside);
  });

  it("is what the place a visitor comes in at is chosen by, with the label at the left foot, where the page has it", async () => {
    const room = await opened(1200, 700);
    room.setSafeArea(PANEL);
    room.set({ frames: "oak" });
    expect(seen(room)).toMatchObject(best(room, 836, true));
    expect(seen(room)).not.toMatchObject(best(room, 836)); // the label along the whole foot of a phone as wide as that
  });
});

describe("the photoreal look switched on and off", () => {
  it("changes how a visitor comes in and how the labels are set at once, whether it is here yet or not, and moves nobody", async () => {
    const asOrdinary = () => vi.mocked(plaques).mock.lastCall![2]!.ordinary;
    const room = await opened(1024, 768, 14);
    expect(asOrdinary()).toBe(true);
    expect(seen(room)).toMatchObject(best(room, 1024));
    expect(best(room, 1024)).not.toEqual(best(room, 1024, undefined, true));
    const before = seen(room);
    room.setLight("https://shop.example/light");
    expect(asOrdinary()).toBe(false);
    expect(seen(room)).toEqual(before);
    void room.overview({ instant: true });
    expect(seen(room)).toMatchObject(best(room, 1024, undefined, true));
    room.setLight(null);
    expect(asOrdinary()).toBe(true);
    void room.overview({ instant: true });
    expect(seen(room)).toMatchObject(best(room, 1024));
    expect(seen(await opened(1024, 768, 14, "https://shop.example/light"))).toMatchObject(best(room, 1024, undefined, true));
  });
});

describe("a tap on the floor", () => {
  it("has the visitor walk there and look as they did, or at a work where that would leave them before bare walls", async () => {
    const room = await opened(390, 844);
    room.setSafeArea(UPRIGHT);
    wait(2000);
    const came = seen(room), on = { ...page, focal: 422 / Math.tan((lensFor(390, 844) * Math.PI) / 360) }, turns = [];
    for (const [across, down] of [[20, 620], [200, 620], [370, 620], [20, 660], [200, 660], [370, 660]]) {
      tap(across, down);
      wait(7000);
      const { x, z, yaw, pitch } = seen(room);
      const look = lookFrom(room.plan()!, room.plan()!.rooms[0], { x, z, yaw: came.yaw, pitch: came.pitch * 0.3 }, on);
      expect(Math.hypot(x - came.x, z - came.z)).toBeGreaterThan(1);
      expect([Math.cos(yaw - look.yaw), pitch]).toEqual([expect.closeTo(1, 6), expect.closeTo(look.pitch, 6)]);
      turns.push(Math.cos(look.yaw - came.yaw) < 0.999);
      void room.overview({ instant: true });
      wait(20);
    }
    expect(new Set(turns).size).toBe(2);
  });
});

describe("a phone that is turned", () => {
  it("has its visitor come in anew who has not taken a step yet, and leaves any other where they are", async () => {
    const room = await opened(390, 844);
    room.setSafeArea(UPRIGHT);
    wait(2000);
    expect(seen(room)).toMatchObject(best(room, 390));
    page = { width: 844, height: 390 };
    room.resize();
    room.setSafeArea(LYING);
    wait(2000);
    expect(seen(room)).toMatchObject(best(room, 844));
    // The browser's bars come and go: nobody is moved for that.
    const before = seen(room);
    page = { width: 844, height: 340 };
    room.resize();
    expect(seen(room)).toMatchObject({ x: before.x, z: before.z, yaw: before.yaw });
    void room.stand({ x: 0.5, z: 0, yaw: 1 }, { instant: true });
    page = { width: 390, height: 844 };
    room.resize();
    expect(seen(room)).toMatchObject({ x: 0.5, z: 0, yaw: 1 });
  });
});

describe("works that are hung another way (D1080)", () => {
  it("are hung round whoever stands before one: they stand before that same work again, wherever it hangs now", async () => {
    const room = await opened(1440, 900);
    room.setSafeArea(PANEL);
    void room.focus(2);
    wait(8000);
    const places = [];
    for (const hanging of [null, "groups", "even"] as const) {
      if (hanging) room.set({ hanging });
      const { x, z, nx, nz } = room.plan()!.placements[2];
      const { eye } = room.describe();
      expect(room.focused()).toBe(2);
      expect((eye.x - x) * nx + (eye.z - z) * nz, "they stand before its wall").toBeGreaterThan(1);
      expect(Math.sin(eye.yaw - Math.atan2(eye.x - x, eye.z - z)), "and look at it").toBeCloseTo(0, 6);
      places.push([x, z].map((v) => v.toFixed(2)).join(" "));
    }
    // It did hang elsewhere in between, and came back.
    expect(places[1]).not.toBe(places[0]);
    expect(places[2]).toBe(places[0]);
  });

  it("move nobody who hangs them from the middle of the room, though a bench stands there", async () => {
    const room = await opened(1440, 900, 3);
    room.set({ passage: "none" });
    const { cx: x, cz: z } = room.plan()!.rooms[0];
    void room.stand({ x, z, yaw: 0.4, pitch: 0 }, { instant: true });
    const before = seen(room);
    const { y } = room.plan()!.placements[0];
    const ids = ["a", "b", "c"];
    const { hang, ...sizes } = roomHanging(hangingOf(room.plan()!, ids, [1, 1, 1]), ids);
    room.set({ ...sizes, hang: hang.map((one) => one?.pin ? { pin: { ...one.pin, y: one.pin.y + 0.2 } } : one) });
    expect(room.plan()!.placements[0].y).toBeCloseTo(y + 0.2, 2);
    expect(seen(room)).toEqual(before);
  });
});
