import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { storePageRows, storePageWith } from "./db";

/**
 * A Lottie or Spline in the Animation component (D972), as a visitor's browser plays it. The Lottie (`e2e/fixtures/animation/spin.json`,
 * a square turning once in two seconds, written by hand) is answered here as the site's storage would; its player comes from the site
 * itself once the box is near. A Spline scene is Spline's viewer, asked for only when the visitor presses; it is answered here too, so
 * the test reaches no one else. No Rive file is tested here: there is none whose licence lets it be kept in the repository.
 */

const base = `http://localhost:${process.env.PORT ?? 3000}`;
const SPIN = `${base}/e2e-vector/spin.json`;
const lottie = (over: Record<string, unknown> = {}) => ({
  id: "spin",
  type: "animation",
  animation: null,
  vector: { kind: "lottie", url: SPIN, width: 1600, height: 1600 },
  alt: "A square turning",
  htmlId: "spin",
  maxWidth: 300,
  ...over,
});

/** Answers the Lottie and Spline's viewer, and lists every address the page asks for. */
async function serve(page: Page): Promise<string[]> {
  const asked: string[] = [];
  page.on("request", (request) => asked.push(request.url()));
  await page.route("**/e2e-vector/spin.json", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: readFileSync(path.join(process.cwd(), "e2e/fixtures/animation/spin.json")) }),
  );
  await page.route("https://my.spline.design/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Scene</title><p>The scene</p>" }));
  return asked;
}

/** The turning square's transform as the SVG draws it now. */
const turn = (page: Page) => page.locator("#spin [data-kz-vector] svg g[transform]").first().getAttribute("transform");

test("a Lottie draws as SVG from the site's own player, in its shape, and turns when it comes into view", async ({ page }) => {
  const asked = await serve(page);
  const url = await storePageWith("lottie", [lottie()]);
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto(url);
  const player = page.locator("#spin [data-kz-vector]");
  await expect(player).toHaveAttribute("data-kz-vector", "ready", { timeout: 15_000 });
  await expect(page.getByRole("img", { name: "A square turning" })).toBeVisible();
  await expect(player.locator("svg")).toHaveCount(1);
  const box = (await player.boundingBox())!;
  expect([Math.round(box.width), Math.round(box.height)]).toEqual([300, 300]);
  // It moves: two readings apart differ.
  const first = await turn(page);
  await expect.poll(() => turn(page)).not.toBe(first);
  // Its player and the file came from the site and its storage; nothing from a CDN.
  expect(asked.filter((one) => !one.startsWith(base) && !one.startsWith("data:"))).toEqual([]);
});

test("with the scroll, it follows the page down and back up", async ({ page }) => {
  await serve(page);
  const spacer = (id: string) => ({ id, type: "row", layout: "1", height: 100, columns: [{ id: `${id}c`, blocks: [{ id: `${id}h`, type: "heading", text: "Rull", level: 2 }] }] });
  const url = await storePageRows("lottie-rull", [
    spacer("top"),
    { id: "mid", type: "row", layout: "1", columns: [{ id: "midc", blocks: [lottie({ play: "scroll" })] }] },
    spacer("end"),
  ]);
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(url);
  const player = page.locator("#spin [data-kz-vector]");
  await player.scrollIntoViewIfNeeded();
  await expect(player).toHaveAttribute("data-kz-vector", "ready", { timeout: 15_000 });
  const at = async (y: number) => {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    // Settled: the same reading twice in a row.
    let last: string | null = null;
    await expect.poll(async () => {
      const now = await turn(page);
      const same = now === last;
      last = now;
      return same;
    }).toBe(true);
    return last;
  };
  const top = await page.evaluate(() => (document.querySelector("#spin") as HTMLElement).getBoundingClientRect().top + window.scrollY);
  const entering = await at(top - 700);
  const middle = await at(top - 250);
  expect(middle).not.toBe(entering);
  // Back up: it runs back to where it was.
  expect(await at(top - 700)).toBe(entering);
});

test.describe("for a visitor who prefers less motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("it rests on a frame and does not move", async ({ page }) => {
    await serve(page);
    const url = await storePageWith("lottie-rolig", [lottie({ loop: true })]);
    await page.goto(url);
    await expect(page.locator("#spin [data-kz-vector]")).toHaveAttribute("data-kz-vector", "ready", { timeout: 15_000 });
    const still = await turn(page);
    await page.waitForTimeout(600);
    expect(await turn(page)).toBe(still);
  });
});

test("a Spline scene is asked for only when the visitor presses", async ({ page }) => {
  const asked = await serve(page);
  const url = await storePageWith("spline", [
    { id: "scene", type: "animation", animation: null, vector: { kind: "spline", url: "https://my.spline.design/e2e-robot/", width: 1600, height: 900 }, alt: "A robot arm", htmlId: "scene", maxWidth: 640 },
  ]);
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto(url);
  const scene = page.locator('#scene [data-kz-vector="spline"]');
  await expect(scene).toBeVisible();
  const box = (await scene.boundingBox())!;
  expect([Math.round(box.width), Math.round(box.height)]).toEqual([640, 360]);
  await expect(scene.locator("iframe")).toHaveCount(0);
  expect(asked.some((one) => one.includes("spline.design"))).toBe(false);
  await scene.getByRole("button").click();
  const frame = scene.locator("iframe");
  await expect(frame).toHaveAttribute("src", "https://my.spline.design/e2e-robot/");
  await expect(frame).toHaveAttribute("title", "A robot arm");
  await expect(page.frameLocator("#scene iframe").getByText("The scene")).toBeVisible();
});
