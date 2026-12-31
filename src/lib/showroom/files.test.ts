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
});
