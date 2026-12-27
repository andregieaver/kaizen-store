import type * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Room } from "./options";
import { dotsTook, finest } from "./sharpness";

/** What stands in for a device: its screen, its memory, and the milliseconds its card takes over a million dots of a walk. `late`: over an answer, whatever was drawn. `asleep`: so many times as long where it has rested. */
interface Device { page: [number, number]; density: number; hz: number; memory?: number; cost: number | ((at: number) => number); late: number; asleep?: number; coarse?: boolean }

const { anything, card } = vi.hoisted(() => {
  /** Something to draw with: whatever is asked of it, it gives more of the same, and a one where a number is wanted. */
  const anything: object = new Proxy(function () {}, {
    get: (_, key) => (key === Symbol.toPrimitive ? () => 1 : key === Symbol.iterator ? function* () {} : key === "then" ? undefined : anything),
    set: () => true,
    apply: () => anything,
    construct: () => anything,
  });
  return { anything, card: { ratio: 1, page: [0, 0], draws: (dots: number) => void dots, answers: () => {}, walk: 0, rests: 0, most: 0, timed: false, seen: "" } };
});
vi.mock("three", async (load) => {
  const context = new Proxy({ readPixels: () => card.answers() }, { get: (own, key) => (key in own ? own[key as "readPixels"] : (anything as never)[key]) });
  const own: Record<string, unknown> = {
    getContext: () => context,
    getPixelRatio: () => card.ratio,
    setPixelRatio: (ratio: number) => void (card.ratio = ratio),
    getDrawingBufferSize: (into: THREE.Vector2) => into.set(card.page[0] * card.ratio, card.page[1] * card.ratio),
  };
  const renderer = new Proxy(function () {}, { construct: () => new Proxy(own, { get: (all, key) => (key in all ? all[key as string] : (anything as never)[key]) }) });
  return { ...(await load<typeof THREE>()), WebGLRenderer: renderer, PMREMGenerator: anything };
});
vi.mock("./photo-room", () => {
  const dots = (share: number) => card.page[0] * card.page[1] * (card.ratio * share) ** 2;
  const from = (camera: THREE.PerspectiveCamera) => (camera.updateMatrixWorld(), camera.matrixWorld.elements.join());
  return {
    PHOTO_WAIT: 0,
    photoRoom: () => ({
      ...Object.fromEntries(["leads", "led", "due", "comes", "awaited", "making", "over", "lives", "wait", "hung", "light", "changed", "dirty", "state", "dispose", "aside", "hopeless"].map((name) => [name, () => 0])),
      on: () => true,
      untimed: () => !card.timed,
      timed: () => void (card.timed = true),
      enough: (count: number) => void (card.most = Math.min(110, Math.round(count))),
      move(camera: THREE.PerspectiveCamera, _: number, { share }: { share: number }) {
        card.seen = from(camera);
        card.walk = share * card.ratio;
        card.rests = 0;
        card.draws(dots(share));
      },
      still: (camera: THREE.PerspectiveCamera) => from(camera) === card.seen,
      rest() {
        if (card.rests < card.most) card.draws(1.8 * dots(1));
        return (card.rests += 1) < card.most;
      },
    }),
  };
});

let now = 0;
let frames: ((at: number) => void)[] = [];
let timers: { at: number; go: () => void }[] = [];
let room: Room | null = null;
/** A room on that device, and what was drawn there from one picture to the next. */
async function visit({ page, density, hz, memory, cost, late, asleep = 1 }: Device) {
  [now, frames, timers] = [1000, [], []];
  Object.assign(card, { ratio: 1, page, walk: 0, rests: 0, most: 0, timed: false, seen: "" });
  let [due, worked] = [0, -1e6]; // when the card is done with all it was given, and since when it works without a rest
  card.draws = (dots) => {
    if (due < now - 60) worked = now;
    const wakes = 1 + (asleep - 1) * Math.max(0, 1 - (now - worked) / 120);
    due = Math.max(due, now) + ((typeof cost === "number" ? cost : cost(now)) * dots * wakes) / 1e6;
  };
  card.answers = () => void (now = Math.max(now, due) + late);
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (frame: (at: number) => void) => frames.push(frame));
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  vi.stubGlobal("window", { setTimeout: (go: () => void, ms: number) => timers.push({ at: now + ms, go }), devicePixelRatio: density });
  vi.stubGlobal("setTimeout", (go: () => void, ms: number) => timers.push({ at: now + ms, go }));
  vi.stubGlobal("clearTimeout", (i: number) => void (timers[i - 1] &&= { at: Infinity, go: () => undefined }));
  vi.stubGlobal("document", anything);
  vi.stubGlobal("navigator", { deviceMemory: memory });
  vi.stubGlobal("Image", class { decode = () => Promise.reject(new Error("no picture")); });
  const { createRoom } = await import("./room");
  const canvas = { clientWidth: page[0], clientHeight: page[1], style: {}, addEventListener: () => undefined, removeEventListener: () => undefined, getBoundingClientRect: () => ({ left: 0, top: 0, width: page[0], height: page[1] }) };
  const works = Array.from({ length: 7 }, (_, i) => ({ key: String(i), title: `Work ${i}`, width: 0.6, height: 0.8, sizes: [480], src: () => "", lines: [] }));
  room = createRoom(canvas as never, { works, name: "A shop", fonts: { display: "serif", body: "serif" }, options: { quality: "auto" } });
  const beat = 1000 / hz;
  /** So many milliseconds go by: how far apart the pictures came, and with how many dots for a point of the page each way each was drawn. */
  const passes = async (ms: number) => {
    const told: { gap: number; ratio: number }[] = [];
    for (const until = now + ms; now < until; ) {
      const before = now;
      // The next picture is shown when the card is done with this one, and never between two beats of the screen.
      now = beat * Math.ceil(Math.max(now + beat, due) / beat - 1e-6);
      for (const timer of timers.filter(({ at }) => at <= now)) {
        const { go } = timer;
        Object.assign(timer, { at: Infinity });
        go();
      }
      for (const frame of frames.splice(0)) frame(now);
      await Promise.resolve();
      if (card.rests === 0) told.push({ gap: now - before, ratio: card.walk });
    }
    return told;
  };
  await passes(6000);
  const places = [{ x: 1.5, z: -1.5, yaw: 0.4, pitch: 0 }, { x: -1.5, z: 2, yaw: -0.6, pitch: 0 }];
  /** A walk through the room and back, as long as that. */
  const walks = async (ms: number) => {
    const told: { gap: number; ratio: number }[] = [];
    for (let i = 0; now < Infinity && told.reduce((sum, { gap }) => sum + gap, 0) < ms; i += 1) {
      void room!.stand(places[i % 2]);
      told.push(...(await passes(700)));
    }
    return told;
  };
  return { passes, walks };
}
afterEach(() => {
  room?.dispose();
  room = null;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The one the owner walked with: 384 by 686 points at 2.81, 120 pictures a second. Its card is quick, but asleep between two pictures, and slow to answer. */
const STRONG: Device = { page: [384, 686], density: 2.8125, hz: 120, memory: 8, cost: 3, late: 11, asleep: 3 };
const WEAK: Device = { page: [360, 780], density: 3, hz: 60, memory: 4, cost: 45, late: 8 };
const LAPTOP: Device = { page: [1536, 730], density: 1.25, hz: 60, memory: 8, cost: 2, late: 1 };
const slow = (told: { gap: number }[]) => told.filter(({ gap }) => gap > 20).length / told.length;
const ratios = (told: { ratio: number }[]) => told.map(({ ratio }) => ratio);

describe("how sharp a device draws the photoreal room", () => {
  it("is as sharp as its screen on a strong phone, on the first walk and at rest, though it is slow to answer", async () => {
    const { walks, passes } = await visit(STRONG);
    expect(card.ratio).toBeCloseTo(2.8125, 3);
    const first = await walks(6000);
    // It held its screen's pace with a quarter of these dots, and was left there. Now it starts with at least what two dots a point are.
    expect(Math.min(...ratios(first))).toBeGreaterThan(1.6);
    expect(first.at(-1)!.ratio).toBeCloseTo(2.8125, 1);
    expect(slow(first)).toBeLessThan(0.01);
    await passes(8000);
    expect([card.ratio, card.most]).toEqual([expect.closeTo(2.8125, 3), 110]);
  });

  it("climbs on the walk where the trial made too little of a strong phone, within some two seconds and by steps nobody sees", async () => {
    const { walks, passes } = await visit({ ...STRONG, late: 45 });
    expect(card.ratio).toBeLessThan(2);
    const first = await walks(4000);
    expect(first[0].ratio).toBeLessThan(1.1);
    ratios(first).reduce((before, ratio) => (expect(ratio / before).toBeLessThan(1.04), ratio));
    // As many as the page has, which was made smaller for it; and at the first stop that is put right.
    let passed = 0;
    const there = first.find(({ gap, ratio }) => ((passed += gap), ratio > 0.99 * card.ratio));
    expect(there).toBeDefined();
    expect(passed).toBeLessThan(2500);
    await passes(3000);
    expect(card.ratio).toBeCloseTo(2, 3);
    await walks(4000);
    await passes(3000);
    expect(card.ratio).toBeCloseTo(2.8125, 3);
    expect((await walks(4000)).at(-1)!.ratio).toBeCloseTo(2.8125, 1);
  });

  it("goes down at once where a weak phone cannot, stays at sixty pictures a second and does not pump", async () => {
    const { walks } = await visit(WEAK);
    await walks(6000);
    const later = await walks(40_000);
    expect(slow(later)).toBeLessThan(0.05);
    const all = ratios(later);
    expect(Math.min(...all)).toBeGreaterThan(0.84);
    expect(Math.max(...all) / Math.min(...all)).toBeLessThan(1.2);
    // Up and down again no more than now and then.
    const turns = all.filter((ratio, i) => i > 0 && ratio < all[i - 1] - 1e-9).length;
    expect(turns).toBeLessThan(8);
    expect(card.ratio).toBeLessThanOrEqual(2);
  });

  it("follows a phone that gets warm, and takes back what it had at rest", async () => {
    let warm = false;
    const { walks, passes } = await visit({ ...STRONG, cost: () => (warm ? 26 : 3) });
    await walks(3000);
    warm = true;
    const hot = await walks(6000);
    expect(slow(hot.slice(200))).toBeLessThan(0.05);
    expect(hot.at(-1)!.ratio).toBeLessThan(1.6);
    await passes(3000);
    expect(card.ratio).toBe(2);
  });

  it("is the whole of it on a laptop's own graphics, from the first step", async () => {
    const { walks } = await visit(LAPTOP);
    const first = await walks(6000);
    expect(new Set(ratios(first))).toEqual(new Set([2]));
    expect(slow(first)).toBe(0);
  });

  it("holds a page without a graphics card up for no trial of the sharper steps, and never asks for more there", async () => {
    const { walks, passes } = await visit({ ...LAPTOP, page: [1200, 800], density: 1, cost: 900, late: 0 });
    await walks(20_000);
    await passes(5000);
    expect(card.ratio).toBeLessThan(2);
  });
});

describe("the dots of a page at rest", () => {
  it("are those of the screen where there is memory for them, and no more than the eye can tell", () => {
    const of = (density: number, points: number, memory = 8) => 2 * finest({ density, memory }, points);
    expect(of(2.8125, 384 * 686)).toBeCloseTo(2.8125, 5);
    for (const [density, points] of [[3.75, 384 * 686], [3, 448 * 998]]) expect(of(density, points) ** 2 * points).toBeLessThanOrEqual(2.4e6 + 1);
    // Little memory, a browser that does not say (an iPhone's), and screens with larger dots.
    expect([of(3, 390 * 844, 4), of(3, 390 * 844, 0), of(2, 1440 * 900), of(1.25, 1536 * 730)]).toEqual([2, 2, 2, 2]);
  });

  it("are told by two pictures, whatever an answer costs", () => {
    for (const late of [0, 4, 30]) for (const cost of [1, 9, 40]) expect(dotsTook(late + cost / 4, late + cost, 0.5)).toBeCloseTo(cost, 9);
    // The smaller was the slower: the card was still asleep.
    expect(dotsTook(14, 12, 0.5)).toBe(0);
  });
});
