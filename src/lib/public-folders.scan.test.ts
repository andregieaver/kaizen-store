import { readdirSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { storeHostRoutes } from "./store-hosts";

/** Folders of `public` no store's page asks for on its own address: Kaizena Flow's site and admin alone do. */
const OURS_ALONE = ["downloads", "embed"];

/**
 * A store on its own address is refused every folder of `public` that the host rules do not share, and says nothing of it: a showroom's
 * garden was black there, and its photoreal look never came (D1047, D1080), and language switchers showed no flags. So a new folder is shared, or named above.
 */
describe("the folders of public on a store's own address", () => {
  const [{ source }] = storeHostRoutes("kaizenstores.com", "https://kaizenaflow.com").rewrites;
  const toStore = new RegExp(`^/${source.slice("/:path(".length, -1)}$`);
  const folders = readdirSync("public", { withFileTypes: true }).filter((one) => one.isDirectory()).map((one) => one.name);

  it("reads the rule as it is", () => {
    expect([toStore.test("/no/p/cup"), toStore.test("/admin"), toStore.test("/_next/static/app.js")]).toEqual([true, true, false]);
  });

  it("are served there, or are ours alone", () => {
    expect(folders.filter((folder) => toStore.test(`/${folder}/file.webp`)).sort()).toEqual(OURS_ALONE);
  });
});
