import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MARKS } from "./files";

const PUBLIC = join(process.cwd(), "public/showroom");
const all = (folder: string): string[] => readdirSync(folder).sort().flatMap((name) => (statSync(join(folder, name)).isDirectory() ? all(join(folder, name)) : [join(folder, name)]));

describe("the files of a photoreal room", () => {
  let asked: string[] = [], there = true;
  beforeEach(() => {
    vi.resetModules();
    [asked, there] = [[], true];
    vi.stubGlobal("fetch", async (url: string) => (asked.push(url), new Response(there ? url : "not there", { status: there ? 200 : 404 })));
  });
  afterEach(() => void vi.unstubAllGlobals());

  it("have a mark of what is in their folder: change MARKS in files.ts to what is said here whenever a file changes", () => {
    const due = Object.fromEntries(Object.keys(MARKS).map((folder) => {
      const hash = createHash("sha256");
      for (const file of all(join(PUBLIC, folder))) hash.update(file.slice(PUBLIC.length)).update(readFileSync(file));
      return [folder, hash.digest("hex").slice(0, 8)];
    }));
    expect(MARKS).toEqual(due);
  });

  it("are fetched once: what the door has asked for is what the room is given, and what the room has asked for the door leaves", async () => {
    const { ahead, fileOf, isAhead } = await import("./files");
    const url = "https://shop.example/showroom/photo/oak.webp";
    expect(isAhead(url)).toBe(false);
    expect(await Promise.all([ahead(url), ahead(url)])).toEqual([true, true]);
    expect(isAhead(url)).toBe(true);
    expect(await (await fileOf(url)).text()).toBe(`${url}?v=${MARKS.photo}`);
    expect(asked).toHaveLength(1);
    expect(isAhead(url)).toBe(false);
    await ahead(url);
    expect(asked).toHaveLength(1);
    // A second room of the same page asks the browser, which has it.
    await fileOf(url);
    expect(asked).toHaveLength(2);
  });

  it("are asked for again by the room where they did not come to the door", async () => {
    const { ahead, fileOf } = await import("./files");
    there = false;
    expect(await ahead("https://light.example/1/done.json")).toBe(false);
    there = true;
    expect((await fileOf("https://light.example/1/done.json")).ok).toBe(true);
    expect(asked).toHaveLength(2);
  });

  it("are asked for again, a little later each time, where the net or the server fails, and once where they are not there", async () => {
    vi.useFakeTimers();
    const { fileOf } = await import("./files");
    const fails = (...how: (number | null)[]) => vi.stubGlobal("fetch", async (url: string) => {
      asked.push(url);
      const status = how.length > 1 ? how.shift()! : how[0];
      if (status === null) throw new TypeError("Failed to fetch");
      return new Response("fine", { status });
    });
    fails(null, 503, 200);
    const coming = fileOf("https://shop.example/a");
    await vi.advanceTimersByTimeAsync(499);
    expect(asked).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(2001);
    expect(await (await coming).text()).toBe("fine");
    expect(asked).toHaveLength(3);
    fails(null);
    const never = expect(fileOf("https://shop.example/b")).rejects.toThrow("Failed to fetch");
    await vi.advanceTimersByTimeAsync(8500);
    await never;
    expect(asked).toHaveLength(7);
    fails(404);
    expect((await fileOf("https://shop.example/c")).status).toBe(404);
    expect(asked).toHaveLength(8);
    vi.useRealTimers();
  });

  // A phone kept the small photograph of the garden for a whole visit: its fine one had failed once, and nobody asked for it again.
  it("are tried anew while somebody looks at the room without them, not more often than every ten seconds, and never again once they are there", async () => {
    vi.useFakeTimers();
    const { untilDone } = await import("./files");
    const work = vi.fn(async () => {
      if (work.mock.calls.length < 3) throw new Error("no room for it");
    });
    const look = untilDone(work);
    for (let second = 0; second < 60; second += 1) {
      void look();
      void look();
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(work).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });
});
