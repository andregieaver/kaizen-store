import { describe, expect, it, vi } from "vitest";

import { roomLots, STRUCK } from "./lots";
import { kitsOf } from "./programs";

type Kind = { floor: string };
const settled = () => new Promise((next) => setTimeout(next, 0));
/** A room whose programs are made when the test says so. `refuses`: the lots the graphics card will not have. */
function room({ tells = true, refuses = [] as number[] } = {}) {
  const begun: { name: string; lot: number; end: (made: boolean) => void }[] = [];
  let lot = 0;
  const make = () => {
    const [mine, name] = [lot, latest];
    return new Promise<boolean>((yes, no) => begun.push({ name, lot: mine, end: (made) => (refuses.includes(mine) ? no(new Error("too long")) : yes(made)) }));
  };
  let latest = "";
  const kits = kitsOf<Kind>({ make }, (kind, which) => ((lot = which), (latest = kind.floor), []));
  const changed = vi.fn();
  const kind = { floor: "oak" };
  kits.want(kind);
  return {
    stock: roomLots(kits, kind, { tells, changed }), kits, changed,
    begun: () => begun.map((one) => one.lot),
    /** That lot is made, or nobody wanted it when its turn came. */
    ends: async (which: number, made = true) => (begun.filter((one) => one.lot === which).forEach((one) => one.end(made)), settled()),
  };
}

describe("the programs of the photoreal room, lot by lot (D1080)", () => {
  it("begins the short one of what falls straight before the walk's long ones, and has the room drawn as it is there: nothing in the room may move", async () => {
    const { stock, changed, begun, ends } = room();
    expect([stock.has(1), stock.has(1), stock.struck()]).toEqual([false, false, false]);
    expect(begun()).toEqual([STRUCK, 1]);
    await ends(STRUCK);
    expect(stock.struck()).toBe(true);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(stock.has(1)).toBe(false);
    await ends(1);
    expect(stock.has(1)).toBe(true);
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it("leaves the walk's own picture on show for good where the graphics card refuses that one, or one of the others", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    for (const [refused, other] of [[STRUCK, 1], [1, STRUCK]]) {
      const { stock, begun, ends } = room({ refuses: [refused] });
      stock.has(1);
      await ends(refused);
      await ends(other);
      // Not there, and not waited for either: the room would be drawn anew without an end.
      expect([stock.has(1), stock.making()]).toEqual([false, false]);
      expect(begun()).toEqual([STRUCK, 1]);
    }
    const { stock, ends } = room({ refuses: [2] });
    stock.has(1);
    await ends(STRUCK);
    await ends(1);
    expect([stock.has(2), stock.making()]).toEqual([false, true]);
    await ends(2);
    expect([stock.has(1), stock.has(2), stock.making()]).toEqual([true, false, false]);
    vi.restoreAllMocks();
  });

  it("begins those of a picture at rest right behind the walk's, once it is known that this device will draw such pictures", async () => {
    const { stock, begun, ends } = room();
    stock.has(1);
    expect(begun()).toEqual([STRUCK, 1]);
    stock.rests(60);
    stock.rests(80);
    expect(begun()).toEqual([STRUCK, 1, 2]);
    await ends(STRUCK);
    await ends(1);
    expect(stock.making()).toBe(true);
    await ends(2);
    stock.has(2);
    await settled();
    expect([stock.has(2), stock.making()]).toEqual([true, false]);
  });

  it("never begins them on a device too slow for any, and only for a visitor who stands still where the browser cannot say when a program is done", async () => {
    const slow = room();
    slow.stock.has(1);
    slow.stock.rests(0);
    await slow.ends(STRUCK);
    await slow.ends(1);
    expect(slow.begun()).toEqual([STRUCK, 1]);
    expect(slow.stock.making()).toBe(false);
    const quiet = room({ tells: false });
    quiet.stock.has(1);
    quiet.stock.rests(60);
    expect(quiet.begun()).toEqual([STRUCK, 1]);
    quiet.stock.has(2);
    expect(quiet.begun()).toEqual([STRUCK, 1, 2]);
  });

  it("asks again for what nobody wanted for a while, and takes nothing for its own that was made for another floor", async () => {
    const { stock, kits, begun, ends } = room();
    stock.has(1);
    kits.want({ floor: "marble" });
    await ends(STRUCK, false);
    await ends(1, false);
    expect([stock.has(1), stock.struck()]).toEqual([false, false]);
    expect(begun()).toEqual([STRUCK, 1]);
    kits.want({ floor: "oak" });
    stock.has(1);
    expect(begun()).toEqual([STRUCK, 1, STRUCK, 1]);
    stock.turns({ floor: "marble" }, 1);
    kits.want({ floor: "marble" });
    await ends(1);
    expect([stock.there(), stock.struck()]).toEqual([1, true]);
    stock.turns({ floor: "stone" }, 0);
    expect([stock.there(), stock.struck()]).toEqual([0, false]);
  });

  it("is done for a room that waits for its mirrors with the walk's and that short one, and tells whoever waits where one is refused", async () => {
    const { stock, ends, begun } = room();
    const waits = stock.walks();
    expect(begun()).toEqual([STRUCK, 1]);
    await ends(STRUCK);
    await ends(1);
    await waits;
    expect([stock.there(), stock.struck()]).toEqual([1, true]);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const refused = room({ refuses: [STRUCK] }), never = refused.stock.walks();
    void refused.ends(STRUCK);
    await expect(never).rejects.toThrow("too long");
    vi.restoreAllMocks();
  });

  it("has the look wait for what the room mirrors where the browser knows its programs already, half as long again at most, and not where they take long", async () => {
    vi.useFakeTimers();
    for (const [look, walk, on, whole] of [[2000, 2600, 2600, true], [2000, 9000, 3000, false], [8000, 8100, 8000, false]] as const) {
      const { stock, kits, begun, ends } = room();
      const from = performance.now();
      let told: unknown[] = [];
      void stock.comes(kits.made({ floor: "oak" }, 0)).then((there) => (told = [performance.now() - from, there]));
      stock.has(1);
      const steps: [number, number][] = [[look, 0], [walk, STRUCK], [walk, 1]];
      for (const [time, lot] of steps) setTimeout(() => void ends(lot), time);
      await vi.advanceTimersByTimeAsync(10_000);
      expect(told).toEqual([on, whole]);
      // Those of a picture at rest come at once behind them then, before it is known how many pictures that will be.
      expect(begun().includes(2)).toBe(whole);
    }
    vi.useRealTimers();
  });
});
