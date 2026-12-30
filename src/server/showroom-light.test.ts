import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
const asked = vi.hoisted(() => ({ urls: [] as string[], files: {} as Record<string, Uint8Array> }));
vi.mock("./replicate-fetch", () => ({
  safeFetch: async (url: string) => {
    asked.urls.push(url);
    const bytes = asked.files[url];
    return bytes ? { ok: true, bytes, contentType: null } : { ok: false, reason: "none" };
  },
}));
vi.mock("./catalog", () => ({ catalogTag: (id: string) => `catalog:${id}` }));

import type { ShowroomBlock } from "@/lib/page-content";
import { SHOWROOM_GLASS } from "@/lib/showroom";
import type { ShowroomWork } from "@/lib/showroom";
import { SHOWROOM_CEILINGS, SHOWROOM_FLOORS, SHOWROOM_PASSAGES } from "@/lib/showroom-choices";
import type { ShowroomLook } from "@/lib/showroom-choices";
import { suitedFrames, type FramedWork } from "@/lib/showroom-frames";

import { lightAddress, roomLight, shapedWorks } from "./showroom-light";

/**
 * Which light a photoreal showroom's room has (D1080): the same for the page and for the job that has it worked out, another as soon as
 * anything the light falls on differs, and none where the room keeps the ordinary look.
 */

const work = (n: number, more: Partial<ShowroomWork> = {}): ShowroomWork => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  key: `work-${n}`,
  title: `Work ${n}`,
  href: `/s/shop/no/products/work-${n}`,
  pictures: [{ url: `https://pictures.example/work-${n}.webp`, width: null }],
  alt: "",
  aspect: n % 2 ? 0.8 : 1.5,
  size: null,
  sizeText: "",
  plaque: [`${n} 000 kr`],
  amount: n * 1000,
  ...more,
});
const works = [1, 2, 3, 4].map((n) => work(n));
type Shown = Pick<ShowroomBlock, "look" | "hang" | "sideCm">;
const key = (look: ShowroomLook, all: ShowroomWork[] = works, more: Partial<Shown> = {}) => roomLight({ look: { photo: true, ...look }, hang: undefined, sideCm: undefined, ...more }, all)?.key ?? null;

afterEach(() => {
  vi.unstubAllEnvs();
  asked.urls = [];
  asked.files = {};
});

describe("the light of a room", () => {
  it("is named by what the light falls on, and by nothing said about the works", () => {
    const own = key({});
    expect(own).toMatch(/^[0-9a-f]{32}$/);
    const told = works.map((one, i) => ({ ...one, title: "Renamed", plaque: ["Sold"], amount: 1, pictures: [{ url: `/other-${i}.webp`, width: 800 }] }));
    expect(key({}, told)).toBe(own);
    const written = JSON.stringify(roomLight({ look: { photo: true }, hang: undefined, sideCm: undefined }, works)!.job);
    for (const word of ["Work", "work-", "pictures.example", "kr", "00000000-0000"]) expect(written).not.toContain(word);
  });

  // Light that is already worked out is found by these names. A change that moves one has every room traced again: hours of it, and for what an owner did not ask for.
  it("has the name it was saved under when the service door had gone (30 December 2026)", () => {
    expect(
      [{}, { frames: "oak" }, { frames: "white", surface: "glass" }, { frames: "canvas" }, { hanging: "groups", plaques: "below" }].map((look) => key(look as ShowroomLook)),
    ).toEqual(["e37a33a6e02d97374e6cee1c51306e59", "669a702332876f2e91d434d3e6bd8222", "5857859f690ce21e2ab22dd85eab55ab", "c5ae61182fa5a81f736014edd9af5c6d", "710934116417a88960eea7e9435c4530"]);
    expect(key({ frames: "oak" }, [work(1, { bare: true }), ...works.slice(1)])).toBe("29e2f32206ecd2b490b99d9a22e282c4");
  });

  it("is another once each work has the frame that suits it, and the old one again with one frame for all", () => {
    const suited = (look: ShowroomLook, all: (ShowroomWork & Pick<FramedWork, "made">)[] = works) => {
      const frames = suitedFrames(look, all);
      return key(look, all.map((one) => ({ ...one, ...(frames[one.id] ? { frame: frames[one.id] } : {}) })));
    };
    expect(suited({ frames: "suited" })).toMatch(/^[0-9a-f]{32}$/);
    expect(suited({ frames: "suited" })).toBe(suited({ frames: "suited", mood: "evening", strips: 0.2 }));
    expect([key({}), key({ frames: "oak" }), key({ frames: "canvas" })]).not.toContain(suited({ frames: "suited" }));
    expect(suited({})).toBe(key({}));
    expect(suited({ frames: "oak" })).toBe(key({ frames: "oak" }));
    // What a product says of its work counts, for its frame goes by that.
    expect(suited({ frames: "suited" }, [{ ...work(1), made: { on: "canvas", year: 1870 } }, ...works.slice(1)])).not.toBe(suited({ frames: "suited" }));
  });

  it("stays the same while lamps, hours, shine and grain are changed: those are drawn at once", () => {
    const own = key({});
    for (const look of [
      { mood: "evening" },
      { mood: "spotlight", spots: 0.2, spotsColour: "#ff0000" },
      { strips: 1, stripsColour: "#00ff00", halo: 0, haloColour: "#0000ff" },
      { wallShine: 0.9, wallGrain: 0.1, worn: 0, floorShine: 0.2, floorGrain: 0.9, ceilingShine: 1, ceilingGrain: 0 },
      { skylight: "tinted" },
      { roof: "large" },
      { bench: "none" },
      { surface: "canvas", canvasEdge: "white" },
      { surface: "glass" },
      { glow: false, lens: false },
    ] satisfies ShowroomLook[])
      expect([look, key(look)]).toEqual([look, own]);
  });

  it("is another as soon as a colour, a shape, a place or the way through differs", () => {
    const keys = [
      key({}),
      key({ walls: "clay" }),
      key({ wallColour: "#223344" }),
      key({ ceiling: "ink" }),
      key({ floorColour: "#665544" }),
      key({ floor: "oak" }),
      key({ floor: "marble" }),
      key({ floor: "mirror" }),
      key({ ceiling: "mirror" }),
      key({ floor: "mirror", ceiling: "mirror" }),
      key({ frames: "oak" }),
      key({ frames: "white" }),
      key({ frames: "canvas" }),
      key({ plaques: "below" }),
      key({ hanging: "groups" }),
      key({ roof: "narrow" }),
      key({ bench: "leather" }),
      key({ bench: "oak" }),
      key({ building: false }),
      key({ passage: "black" }),
      key({ passage: "slats" }),
      key({ passage: "painted" }),
      // What comes in by the windows: which there are, the season outside them, and the blinds, their turn and their cloth.
      key({ garden: true }),
      key({ cornerWest: true }),
      key({ garden: true, outside: "lawn" }),
      key({ garden: true, outside: "drawn" }),
      key({ garden: true, outside: "drawn", season: "winter" }),
      key({ garden: true, blinds: "vertical" }),
      key({ garden: true, blinds: "vertical", blindTurn: 0.3 }),
      key({ garden: true, blinds: "vertical", blindColour: "#223344" }),
      key({}, works.slice(0, 3)),
      key({}, [work(1, { aspect: 0.81 }), ...works.slice(1)]),
      key({}, [work(1, { size: { widthCm: 60, heightCm: 80 } }), ...works.slice(1)]),
      key({}, [work(1, { bare: true }), ...works.slice(1)]),
      key({}, works, { sideCm: 140 }),
      key({}, works, { hang: { works: { [works[0].id]: { scale: 1.2 } } } }),
    ];
    expect(keys.every(Boolean)).toBe(true);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("is there for every choice of a room: each floor and ceiling, mirrors too, each way through, and each window on the garden", () => {
    const looks: ShowroomLook[] = [
      ...SHOWROOM_FLOORS.map((floor) => ({ floor })),
      ...SHOWROOM_CEILINGS.map((ceiling) => ({ ceiling })),
      ...SHOWROOM_PASSAGES.map((passage) => ({ passage })),
      ...SHOWROOM_GLASS.map((glass) => ({ [glass]: true })),
      { floor: "mirror", ceiling: "mirror", garden: true, garden2: true, blinds: "vertical", cornerBlinds: "vertical", corner2West: true },
    ];
    for (const look of looks) expect([look, key(look)]).toEqual([look, expect.stringMatching(/^[0-9a-f]{32}$/)]);
    // The second room's windows count only while there is one.
    expect(key({ garden2: true }, works.slice(0, 3))).toBe(key({}, works.slice(0, 3)));
  });

  it("is that of the room a visitor enters: works for business buyers alone are not in it", () => {
    expect(key({}, [...works, work(5, { only: "for-business" })])).toBe(key({}));
    expect(key({}, [...works, work(5, { only: "for-private" })])).not.toBe(key({}));
    expect(key({}, [work(5, { only: "for-business" })])).toBeNull();
  });

  it("is none where the room keeps the ordinary look, or a picture's shape is not known", () => {
    expect(roomLight({ look: {}, hang: undefined, sideCm: undefined }, works)).toBeNull();
    expect(roomLight({ look: undefined, hang: undefined, sideCm: undefined }, works)).toBeNull();
    expect(key({}, [])).toBeNull();
    expect(key({}, [...works, work(5, { aspect: null })])).toBeNull();
  });

  it("lies at a public address the browser asks, once there is a tracer", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.example");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    const light = roomLight({ look: { photo: true }, hang: undefined, sideCm: undefined }, works);
    vi.stubEnv("SHOWROOM_LIGHT_URL", "");
    expect(lightAddress(light)).toBeNull();
    vi.stubEnv("SHOWROOM_LIGHT_URL", "https://someone--room-light.eu-west.modal.run");
    expect(lightAddress(light)).toBe(`https://project.supabase.example/storage/v1/object/public/showroom-light/${light!.key}`);
    expect(lightAddress(null)).toBeNull();
    vi.stubEnv("SHOWROOM_LIGHT_URL", "https://elsewhere.example/light");
    expect(() => lightAddress(light)).toThrow(/modal\.run/);
  });
});

describe("the shapes of pictures the library does not know", () => {
  const gif = (width: number, height: number) => Uint8Array.from([..."GIF89a"].map((c) => c.charCodeAt(0)).concat([width & 255, width >> 8, height & 255, height >> 8, 0, 0, 0]));
  const unknown = (n: number, url: string) => work(n, { aspect: null, pictures: [{ url, width: null }] });

  it("are read from the files, a drawing's from its text, and the others are not asked for", async () => {
    asked.files["https://pictures.example/a.gif"] = gif(600, 400);
    asked.files["https://pictures.example/b.svg"] = new TextEncoder().encode('<svg viewBox="0 0 300 450"></svg>');
    const read = await shapedWorks("store", [works[0], unknown(5, "https://pictures.example/a.gif"), unknown(6, "https://pictures.example/b.svg"), unknown(7, "https://pictures.example/a.gif")]);
    expect(read.map((one) => one.aspect)).toEqual([0.8, 1.5, 2 / 3, 1.5]);
    expect(asked.urls).toEqual(["https://pictures.example/a.gif", "https://pictures.example/b.svg"]);
  });

  it("stay unknown where a file cannot be read, and the room keeps the ordinary look", async () => {
    asked.files["https://pictures.example/c.webp"] = new TextEncoder().encode("not a picture");
    const read = await shapedWorks("store", [works[0], unknown(5, "https://pictures.example/gone.webp"), unknown(6, "https://pictures.example/c.webp")]);
    expect(read.map((one) => one.aspect)).toEqual([0.8, null, null]);
    expect(key({}, read)).toBeNull();
  });

  it("ask nothing when every shape is known", async () => {
    expect(await shapedWorks("store", works)).toEqual(works);
    expect(asked.urls).toEqual([]);
  });
});
