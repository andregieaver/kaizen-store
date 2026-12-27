import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Garden } from "./garden";
import type { OutsideKey } from "./options";
import { kindOf, roomGarden } from "./room-garden";

const made = vi.hoisted(() => ({ asked: [] as string[], fails: "" }));
const garden = vi.hoisted(() => (kind: string) => {
  made.asked.push(kind);
  return { kind, ready: made.fails === kind ? Promise.reject(new Error("offline")) : Promise.resolve(), setSeason: () => {}, setMood: () => {}, pause: vi.fn(), dispose: vi.fn() };
});
vi.mock("./garden", () => ({ createGarden: () => garden("drawn") }));
vi.mock("./photographed/garden", () => ({ createGarden: (_: unknown, kind: string) => garden(kind) }));

type Made = Garden & { kind: string; pause: ReturnType<typeof vi.fn>; dispose: ReturnType<typeof vi.fn> };
const drained = async () => {
  for (let i = 0; i < 20; i++) await new Promise((done) => setTimeout(done, 0));
};

function room(outside: OutsideKey, how: { glass?: boolean; photo?: boolean; still?: boolean } = {}) {
  const state = { glass: how.glass ?? true, photo: how.photo ?? true, has: null as Made | null, gone: false };
  const options = { outside, season: "summer", mood: "daylight", garden: true };
  const uniforms = new Proxy({}, { get: () => ({ value: null }) });
  const said: string[] = [];
  const want = roomGarden({ options, renderer: {}, win: uniforms, seen: uniforms, glassVeil: {}, roomGlow: {} } as never, { reducedMotion: how.still, onGarden: (word: string) => said.push(word) } as never, {
    asked: () => state.glass,
    coming: () => state.photo,
    has: () => state.has,
    gone: () => state.gone,
    roomy: () => false,
    sky: {} as never,
    pictured: () => {},
    changed: () => {},
    here: (one) => (state.has = one as Made),
    settled: () => {},
  });
  return { state, options, want, said };
}

beforeEach(() => {
  made.asked.length = 0;
  made.fails = "";
  vi.stubGlobal("document", { baseURI: "https://a.example/" });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("which garden a room fetches", () => {
  it("fetches none for a room without glass on one", async () => {
    room("lawn", { glass: false }).want();
    await drained();
    expect(made.asked).toEqual([]);
  });

  it("fetches the drawn garden alone where no photograph is chosen, or where the photoreal look will not come", async () => {
    for (const { want } of [room("drawn"), room("court", { photo: false })]) {
      made.asked.length = 0;
      want();
      await drained();
      expect(made.asked).toEqual(["drawn"]);
    }
  });

  it("fetches a chosen photograph alone, and once", async () => {
    const { want, state } = room("court");
    want();
    want();
    await drained();
    want();
    await drained();
    expect(made.asked).toEqual(["court"]);
    expect(state.has?.kind).toBe("court");
  });

  it("keeps the garden it has until the next one is there, and lets go of one nobody wants any more", async () => {
    const { want, state, options } = room("lawn");
    want();
    await drained();
    options.outside = "court";
    want();
    expect(state.has?.kind).toBe("lawn");
    options.outside = "drawn";
    want();
    await drained();
    expect(state.has?.kind).toBe("drawn");
    expect(made.asked).toContain("drawn");
  });

  it("shows the drawn garden when a photograph does not come", async () => {
    made.fails = "lawn";
    const { want, state, options, said } = room("lawn");
    want();
    await drained();
    expect(made.asked).toEqual(["lawn", "drawn"]);
    expect(options.outside).toBe("drawn");
    expect(state.has?.kind).toBe("drawn");
    expect(said).not.toContain("failed");
  });

  it("asks again once a photograph is there, for the light may turn out to be another room's only then", async () => {
    const { want, state } = room("lawn");
    want();
    state.photo = false;
    await drained();
    expect(made.asked).toEqual(["lawn", "drawn"]);
    expect(kindOf(state.has!)).toBe("drawn");
  });

  it("holds the wind still for a visitor who asked for less motion", async () => {
    const { want, state } = room("lawn", { still: true });
    want();
    await drained();
    expect(state.has?.pause).toHaveBeenCalledWith(true);
  });
});
