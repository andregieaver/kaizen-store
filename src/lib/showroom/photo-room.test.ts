import type * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LightState } from "./options";
import type { PhotoHost } from "./photo-room";
import { roomGarden } from "./room-garden";

// What is decided here is tested, not what is drawn: the look itself, the room's solid things and the card's trial picture are stood in for.
interface Look {
  leads: () => boolean;
  first: Promise<unknown>;
  state: { mirrored: number };
  /** Whether programs of it are still being made. */
  making: boolean;
  /** Whether the graphics card has the store's name back, which was cut for this look. */
  freed: boolean;
  /** Its light has come, then its programs are made, and then all is there that it is drawn with. */
  known: () => void;
  linked: () => void;
  ready: () => void;
}
const device = vi.hoisted(() => ({ card: true as boolean | null, quick: true, fits: true, after: true, planted: Promise.resolve() as Promise<void>, waits: false, looks: [] as Look[] }));
vi.mock("./room-timed", () => ({ hasCard: () => device.card }));
vi.mock("./solid", () => ({ solidRoom: () => ({ works: [] }) }));
vi.mock("./light-map", () => ({ litRoom: (things: unknown) => things }));
vi.mock("./photo-look", () => ({ glazed: () => false }));
vi.mock("./textures", () => ({ lettering: () => ({ canvas: {} }), plaques: (entries: unknown[]) => ({ canvas: null, cells: entries.map(() => ({ size: [0.13, 0.07] })) }), printed: () => 1 }));
vi.mock("./photo", () => ({
  createPhoto: (_: unknown, { leads, first }: Look) => {
    const state = { mirrored: 0 };
    let [known, linked, ready] = [() => {}, () => {}, () => {}];
    const look = { known: new Promise<void>((yes) => (known = yes)), quick: Promise.resolve(device.quick), linked: new Promise<void>((yes) => (linked = yes)), ready: new Promise<void>((yes) => (ready = yes)), fits: () => device.fits, waits: () => device.waits, state: () => state };
    const made: Look = { leads, first, state, making: false, freed: false, known, linked, ready };
    device.looks.push(made);
    const build = ({ decals }: { decals: { map: THREE.Texture }[] }) => decals.forEach(({ map }) => map.addEventListener("dispose", () => (made.freed = true)));
    return { ...look, ...Object.fromEntries(["wear", "paint", "dispose", "picture", "tried"].map((name) => [name, () => undefined])), build, making: () => made.making };
  },
}));

const garden = vi.hoisted(() => (kind: string) => ({ kind, ready: device.planted, setSeason: () => undefined, setMood: () => undefined, pause: () => undefined, dispose: () => undefined }));
vi.mock("./garden", () => ({ createGarden: () => garden("drawn") }));
vi.mock("./photographed/garden", () => ({ createGarden: (_: unknown, kind: string) => garden(kind) }));

const open: { dispose(): void }[] = [];
/** A page that opens a room with a light: what it was told, and what is asked of it. `answers`: whether the light's note is there. */
async function opened({ fresh = true, answers = true, walks = true, tells = true, shown = [] as object[], outside = "", planting = null as Promise<unknown> | null } = {}) {
  vi.resetModules(); // what a page finds out about its device it keeps
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  vi.stubGlobal("document", { baseURI: "https://shop.example/" });
  // The look's own code comes beside the light's note. Asked for twice at once, a module would not be stood in for.
  vi.stubGlobal("fetch", async () => (await vi.dynamicImportSettled(), new Response("{}", { status: answers ? 200 : 404 })));
  const { photoRoom } = await import("./photo-room");
  const told: LightState[] = [];
  const settled = vi.fn();
  const walked = vi.fn<PhotoHost["walks"]>(() => walks);
  const labelled = vi.fn<PhotoHost["labelled"]>();
  const room = {
    ring: {}, options: { quality: "auto" }, first: new Promise(() => undefined), fresh: () => fresh, planting: () => planting, parts: () => ({ shown, ink: {}, sign: { updateMatrixWorld: () => undefined } }), pictures: new Map(),
    fonts: { body: '"Fraunces", serif', display: "serif" }, labelled, changed: () => undefined, turning: () => undefined, turned: () => undefined, settled, walks: walked, told: (state: LightState) => told.push(state),
  } as unknown as PhotoHost;
  // A room with a window has a garden behind it, which it asks for as `room.ts` does; until that is there the window is a wall.
  const seen = { kinds: [] as string[] };
  let there: { kind: string } | null = null;
  const uniforms = new Proxy({}, { get: () => ({ value: null }) });
  const want = outside === "" ? () => undefined : roomGarden({ options: { outside }, renderer: {}, win: uniforms, seen: uniforms } as never, {} as never, {
    asked: () => true, coming: () => photo.comes(there !== null), has: () => there as never, gone: () => false, roomy: () => false, sky: {} as never, pictured: () => undefined, changed: () => undefined, settled: () => undefined,
    here: (one) => {
      there = one as never;
      seen.kinds.push((one as unknown as { kind: string }).kind);
      if (seen.kinds.length > 1) return;
      device.fits = device.after;
      photo.hung();
    },
  });
  Object.assign(room, { turned: want, told: (state: LightState) => (told.push(state), want()) });
  const photo = photoRoom({ extensions: { has: () => tells }, capabilities: { getMaxAnisotropy: () => 1 } } as unknown as THREE.WebGLRenderer, room);
  open.push(photo);
  photo.light("/light/1");
  want();
  return { photo, told, settled, walked, labelled, seen };
}
/** The look of that number, once it is begun. */
const begun = async (number: number) => {
  await vi.waitFor(() => expect(device.looks).toHaveLength(number));
  return device.looks[number - 1];
};
/** Whether that has happened by now. */
const over = async (what: Promise<unknown>) => {
  let done = false;
  void what.then(() => (done = true));
  await new Promise((next) => setTimeout(next, 5));
  return done;
};

beforeEach(() => void Object.assign(device, { card: true, quick: true, fits: true, after: true, planted: Promise.resolve(), waits: false, looks: [] }));
afterEach(async () => {
  for (const photo of open.splice(0)) photo.dispose();
  await vi.dynamicImportSettled();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("which look a visitor sees first", () => {
  it("is the photoreal one on a device that is quick: the room makes nothing for the ordinary one until it is on", async () => {
    const { photo, told } = await opened();
    expect(photo.leads()).toBe(true);
    const look = await begun(1);
    expect(look.leads()).toBe(true);
    // Its long programs wait until the light is known to be this room's.
    expect(await over(look.first)).toBe(false);
    look.known();
    expect(await over(look.first)).toBe(true);
    expect(photo.leads()).toBe(true);
    look.ready();
    await vi.waitFor(() => expect(told).toEqual(["coming", "on"]));
    expect(photo.on()).toBe(true);
    expect([photo.leads(), look.leads()]).toEqual([false, false]);
  });

  // The benches of the look that draws the room are in a visitor's way: from the first step on, and never those that nobody sees.
  it("counts as the room's own until it is known that it will not draw it", async () => {
    const { photo } = await opened();
    expect(photo.aside()).toBe(false);
    const look = await begun(1);
    look.known();
    look.ready();
    await vi.waitFor(() => expect(photo.on()).toBe(true));
    expect(photo.aside()).toBe(false);
    // The room is changed until its light is another room's.
    device.fits = false;
    photo.hung();
    expect([photo.on(), photo.aside()]).toEqual([false, true]);
    const late = await opened({ answers: false });
    await vi.waitFor(() => expect(late.told).toEqual(["waiting"]));
    expect(late.photo.aside()).toBe(true);
    late.photo.light(null);
    expect(late.photo.aside()).toBe(false);
  });

  it("is whichever comes first once four seconds are over: from then on both are made, and the visitor is spared again", async () => {
    const { photo } = await opened();
    const look = await begun(1);
    look.known();
    expect(await over(look.first)).toBe(true);
    const now = performance.now();
    vi.spyOn(performance, "now").mockReturnValue(now + 4000);
    expect([photo.leads(), look.leads()]).toEqual([false, false]);
    expect(photo.led()).toBe(true);
    look.ready();
    await vi.waitFor(() => expect(photo.on()).toBe(true));
  });

  it("is the photoreal one where its programs are made within those four seconds: it has as long again to use them for the first time", async () => {
    const { photo } = await opened();
    const look = await begun(1);
    look.known();
    const now = Math.ceil(performance.now()); // whole: added up in another order, a broken number differs in its last digit
    const clock = vi.spyOn(performance, "now").mockReturnValue(now + 3900);
    look.linked();
    await over(Promise.resolve());
    clock.mockReturnValue(now + 7800);
    expect(photo.leads()).toBe(true);
    clock.mockReturnValue(now + 7900);
    expect(photo.leads()).toBe(false);
  });

  it("is mostly the ordinary one where the light takes longer than that to come: the other's long programs wait for it then", async () => {
    const { photo } = await opened();
    const look = await begun(1);
    const now = performance.now();
    vi.spyOn(performance, "now").mockReturnValue(now + 4000);
    look.known();
    expect(await over(look.first)).toBe(false);
    expect(photo.led()).toBe(true);
  });

  it("is the ordinary one where the light is another room's, where half the room is a mirror, where programs take long to be made, and where there is no light", async () => {
    for (const how of [{ fits: false }, { fits: true, waits: true }, { waits: false, quick: false }]) {
      Object.assign(device, how, { looks: [] });
      const { photo } = await opened();
      const look = await begun(1);
      look.known();
      expect(await over(look.first)).toBe(false);
      expect([photo.leads(), look.leads(), photo.led()]).toEqual([false, false, false]);
    }
    const none = await opened({ answers: false });
    await vi.waitFor(() => expect(none.told).toEqual(["waiting"]));
    expect(none.photo.leads()).toBe(false);
  });

  it("is the photoreal one in a room with windows too: its programs are begun beside the garden, and it is on only once that is there", async () => {
    for (const after of [true, false]) {
      let plant = () => {};
      const planting = new Promise<void>((yes) => (plant = yes));
      Object.assign(device, { fits: false, looks: [] });
      const { photo, told } = await opened({ planting });
      const look = await begun(1);
      look.known();
      expect(await over(look.first)).toBe(true);
      look.ready();
      await over(Promise.resolve());
      expect([photo.leads(), told]).toEqual([true, ["coming"]]);
      device.fits = after; // with its windows open the room is the one the light was traced for, or is not
      plant();
      await vi.waitFor(() => expect(told).toEqual(["coming", after ? "on" : "other"]));
      expect(photo.leads()).toBe(false);
    }
  });

  it("is the ordinary one where that is on show already, where a program cannot be asked after, and where the trial does not tell", async () => {
    expect((await opened({ fresh: false })).photo.leads()).toBe(false);
    expect((await opened({ tells: false })).photo.leads()).toBe(false);
    device.card = null;
    const { photo } = await opened();
    expect(photo.leads()).toBe(false);
    expect(photo.due()).toBe(true);
  });

  it("is the ordinary one at once where the other's programs take long: nobody is kept at the door for that", async () => {
    for (const quick of [true, false]) {
      Object.assign(device, { card: null, quick, looks: [] });
      const { photo, settled } = await opened();
      await begun(1);
      await over(Promise.resolve());
      expect([photo.due(), photo.awaited()]).toEqual([true, quick]);
      expect(settled).toHaveBeenCalledTimes(quick ? 0 : 1);
    }
  });

  it("is the ordinary one without a graphics card, and nothing is made for the other but for staff who ask for it", async () => {
    device.card = false;
    const { photo, told } = await opened();
    expect(told).toEqual(["weak"]);
    expect(photo.due()).toBe(false);
    expect(device.looks).toHaveLength(0);
    photo.light("/light/1", true);
    (await begun(1)).ready();
    await vi.waitFor(() => expect(photo.on()).toBe(true));
  });

  it("is the ordinary one where a walk through the other would crawl", async () => {
    const { photo, told } = await opened({ walks: false });
    (await begun(1)).ready();
    await vi.waitFor(() => expect(told).toEqual(["coming", "weak"]));
    expect(photo.on()).toBe(false);
    expect(photo.leads()).toBe(false);
  });

  it("is not taken for too slow by the ordinary one's pictures where there is a graphics card: a walk through it is timed there, and longer", async () => {
    for (const card of [true, null]) {
      Object.assign(device, { card, looks: [] });
      const { photo, told, walked } = await opened();
      const look = await begun(1);
      photo.hopeless();
      expect(told).toEqual(card ? ["coming"] : ["coming", "weak"]);
      if (!card) continue;
      look.ready();
      await vi.waitFor(() => expect(photo.on()).toBe(true));
      expect(walked).toHaveBeenCalledExactlyOnceWith(expect.anything(), true);
    }
  });
});

describe("the store's name, cut for the photoreal look", () => {
  it("is let go of with the look, on a device too weak for it and where staff switch it off, and is there again for the next", async () => {
    const { told } = await opened({ walks: false });
    const tried = await begun(1);
    tried.ready();
    await vi.waitFor(() => expect(told).toEqual(["coming", "weak"]));
    expect(tried.freed).toBe(true);

    device.looks = [];
    const { photo } = await opened();
    const one = await begun(1);
    one.ready();
    await vi.waitFor(() => expect(photo.on()).toBe(true));
    // Another light for the same room: the look before it goes, and the name is in the next.
    photo.light("/light/2");
    const other = await begun(2);
    other.ready();
    await vi.waitFor(() => expect(photo.state()).toBe(other.state));
    expect([one.freed, other.freed]).toEqual([false, false]);
    photo.light(null);
    expect(photo.on()).toBe(false);
    expect([one.freed, other.freed]).toEqual([true, true]);
    photo.light("/light/1");
    const again = await begun(3);
    again.ready();
    await vi.waitFor(() => expect(photo.on()).toBe(true));
    expect(again.freed).toBe(false);
  });
});

describe("a photograph behind the glass", () => {
  it("gives way to the drawn garden where the light is not there, does not come, or is too much for the device", async () => {
    const waiting = await opened({ answers: false, outside: "lawn" });
    await vi.waitFor(() => expect(waiting.seen.kinds.at(-1)).toBe("drawn"));
    expect(waiting.told).toEqual(["waiting"]);
    device.card = false;
    const weak = await opened({ outside: "lawn" });
    await vi.waitFor(() => expect(weak.seen.kinds).toEqual(["drawn"]));
    expect(weak.told).toEqual(["weak"]);
  });

  it("is waited for while the light seems another room's only because the windows are walls still", async () => {
    let plant = () => {};
    Object.assign(device, { fits: false, planted: new Promise<void>((yes) => (plant = yes)) });
    const { photo, seen, told } = await opened({ outside: "lawn" });
    const look = await begun(1);
    look.ready();
    await vi.waitFor(() => expect(told).toEqual(["coming", "other"]));
    expect(photo.due()).toBe(false);
    plant();
    await vi.waitFor(() => expect(photo.on()).toBe(true));
    expect(seen.kinds).toEqual(["lawn"]);
  });

  it("gives way as well once the windows are open and the light is another room's all the same", async () => {
    Object.assign(device, { fits: false, after: false });
    const { photo, seen } = await opened({ outside: "court" });
    const look = await begun(1);
    look.ready();
    await vi.waitFor(() => expect(seen.kinds.at(-1)).toBe("drawn"));
    expect([photo.on(), photo.comes(true)]).toEqual([false, false]);
  });
});

describe("the labels of the photoreal look, in a typeface of their own", () => {
  it("are as large as that needs, which the room is told for the stickers that hang by them, and as large as the ordinary look's once it goes", async () => {
    const { photo, labelled } = await opened({ shown: [{ key: "pitcher", title: "Pitcher", lines: ["kr 790"] }] });
    const look = await begun(1);
    expect(labelled).not.toHaveBeenCalled();
    look.ready();
    await vi.waitFor(() => expect(photo.on()).toBe(true));
    expect(labelled.mock.calls).toEqual([[[[0.13, 0.07]]]]);
    photo.light(null);
    expect(labelled).toHaveBeenLastCalledWith(null);
  });
});

describe("how long a device takes over the photoreal look", () => {
  it("is asked again once all is in it that the room mirrors, and for the next light as well", async () => {
    const { photo } = await opened();
    const one = await begun(1);
    one.ready();
    await vi.waitFor(() => expect(photo.on()).toBe(true));
    photo.timed(false); // as the look comes on, without what the room mirrors
    expect(photo.untimed()).toBe(false);
    one.state.mirrored = 0.6;
    expect(photo.untimed()).toBe(false);
    // The programs of the pictures at rest are made by the processors that draw the room, too: beside them it would seem slower than it is, for the whole visit.
    one.state.mirrored = 1;
    one.making = true;
    expect(photo.untimed()).toBe(false);
    one.making = false;
    expect(photo.untimed()).toBe(true);
    photo.timed(false);
    expect(photo.untimed()).toBe(false);
    photo.light("/light/2");
    const other = await begun(2);
    other.ready();
    await vi.waitFor(() => expect(photo.state()).toBe(other.state));
    expect(photo.untimed()).toBe(false);
    other.state.mirrored = 1;
    expect(photo.untimed()).toBe(true);
  });

  it("is asked once where the look waited for its mirrors, and where the device had much to spare without them", async () => {
    for (const mirrored of [1, 0]) {
      device.looks = [];
      const { photo } = await opened();
      const look = await begun(1);
      look.state.mirrored = mirrored;
      look.ready();
      await vi.waitFor(() => expect(photo.on()).toBe(true));
      photo.timed(mirrored === 0);
      look.state.mirrored = 1;
      expect(photo.untimed()).toBe(false);
    }
  });
});
