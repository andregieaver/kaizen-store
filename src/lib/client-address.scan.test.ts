import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/** Files that read the headers themselves, each with why. */
const EXCEPT = new Map([
  ["src/lib/client-address.ts", "the reader"],
  ["src/server/connect.ts", "sends the address to the payment provider, and changes to payments are the owner's to make"],
  ["src/server/analytics-visits.ts", "the store page's entries that reach it are at their ceiling of files (route-load.graph.scan.test.ts)"],
]);

describe("one reader of the caller's address (code review step 3.16)", () => {
  it("is not done by hand anywhere else", () => {
    const found = readdirSync("src", { recursive: true, encoding: "utf8" })
      .map((name) => path.join("src", name).split(path.sep).join("/"))
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
      .filter((file) => /x-forwarded-for|x-real-ip/i.test(readFileSync(file, "utf8")));
    expect(found.filter((file) => !EXCEPT.has(file)), "Read it with clientAddress() (src/lib/client-address.ts).").toEqual([]);
    expect([...EXCEPT.keys()].filter((file) => !found.includes(file)), "No longer reads the headers: take it off the list.").toEqual([]);
  });
});
