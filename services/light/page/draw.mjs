// draw.mjs <page's folder> <views.json> <number of the view> <out folder> : draws one view of a room and writes <its name>.png. A view:
// { name, room, pose: { x, z, yaw, pitch }, more?, set?, size?: [1200, 800], scale?: 2, samples?: 200, at?: 40000, angle?: "d3d11", clock?: true, calm?: true, only?: "GLOSS", walk?: { from: { x, z, yaw, pitch }, pictures?: 6 },
// film?: { pictures?: 10, every?: 1, from? } }.
// With `walk` the visitor comes to the pose from there: each picture on the way is written as it is seen on the move (<its name>-1.png and on, the last
// of them from the pose itself), and then the one at rest. With `film` the clock goes on, `every` seconds from picture to picture (<its name>-film-1.png and on): what somebody sees who stays
// there while the clouds pass, or, `from` somewhere, on the way to the pose, with the sun coming and going as it does for them. Drawn without a graphics card, so minutes a view. On Windows the browser hands the shaders
// to Direct3D and on a Mac to Metal, as it does on visitors' own machines: how long they take to be made there is said for each view.
import { createReadStream, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";

import { chromium } from "playwright-core";

import { alone, FRESH, listen, said } from "./clock.mjs";

const [folder, list, number, out] = process.argv.slice(2);
const view = JSON.parse(readFileSync(list, "utf8"))[Number(number)];
const [width, height] = view.size ?? [1200, 800];
const KINDS = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".jpg": "image/jpeg" };
const missing = [];
const server = createServer((ask, answer) => {
  const { pathname } = new URL(ask.url, "http://page");
  const file = path.join(folder, path.normalize(decodeURIComponent(pathname)));
  try {
    if (!statSync(file).isFile()) throw new Error("not a file");
    answer.writeHead(200, { "content-type": KINDS[path.extname(file)] ?? "application/octet-stream" });
    createReadStream(file).pipe(answer);
  } catch {
    if (pathname !== "/favicon.ico") missing.push(pathname);
    answer.writeHead(404).end();
  }
}).listen(0);
// Mesa's renderer would else read a texture between two of its dots in 256 steps alone, where every graphics card knows many more: the light, which is stored in
// stops, lay on the walls in pale rectangles.
const env = { ...process.env, GALLIVM_PERF: "no_aos_sampling" };
const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: "chrome" }), env, args: [`--use-angle=${view.angle ?? { win32: "d3d11-warp", darwin: "metal" }[process.platform] ?? "swiftshader"}`, "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", ...(view.clock ? FRESH : [])] });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: view.scale ?? 1 });
const wrong = [];
page.on("pageerror", (error) => wrong.push(error.message));
page.on("console", (message) => message.type() === "error" && wrong.push(message.text()));
const more = JSON.stringify({ ...(view.scale > 1 ? {} : { quality: "low" }), ...view.more });
const clock = view.clock ? await listen(page) : null;
// Every picture at the same time of the clock (`at`, in seconds), so that two of them differ by nothing but what was changed: the clouds are where they were. The visitor came
// in at 40,000: a thin one is before the sun, as it is then for everybody (photo-sky.ts, sunBy). From 40,095 to 40,135 it is out.
await page.addInitScript((at) => {
  window.past = 0; // so many seconds later it is by now (`film`)
  Date.now = () => (at + window.past) * 1000;
  Object.defineProperty(performance, "timeOrigin", { get: () => 40_000_000 - performance.now() });
}, view.at ?? 40_000);
// Without a graphics card the page's drawing takes the processor from the programs that are being made: `calm` lets it draw only twice a second until all of
// the walk's are there, and so tells how long they take where a card does the drawing.
if (view.calm)
  await page.addInitScript(() => {
    const ask = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (draw) => (window.room?.describe().photo?.mirrored > 0 ? ask(draw) : window.setTimeout(() => ask(draw), 500));
  });
const opened = Date.now();
// A view takes a minute or two. Where it takes longer, the page says every two minutes how far it is, or a machine that stands still would tell nobody what it waits for.
const waits = setInterval(async () => {
  const asked = page.evaluate(() => JSON.stringify({ when: window.when, photo: window.room?.describe().photo })).catch((error) => error.message);
  const far = await Promise.race([asked, new Promise((go) => setTimeout(() => go("the page does not answer"), 20_000))]);
  console.log(`${view.name}: not done after ${Math.round((Date.now() - opened) / 1000)} s, ${far}; the page said: ${wrong.join(" ") || "nothing"}`);
}, 120_000);
await page.goto(`http://localhost:${server.address().port}/index.html?room=${view.room}&more=${encodeURIComponent(more)}${view.light ? `&light=${view.light}` : ""}`);
const card = await page.evaluate(() => {
  const gl = document.createElement("canvas").getContext("webgl2");
  return gl ? gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL) : "no graphics card that knows WebGL 2";
});
console.log(`${view.name}: drawn by ${card}`);
const told = async () => console.log(`${view.name}: ${JSON.stringify(await page.evaluate(() => window.when))}\n${await said(page, clock)}`);
/** Waits for the page, and says what the page said where it does not come. */
const until = (there, timeout) =>
  page.waitForFunction(there, null, { timeout, polling: 250 }).catch(async (error) => {
    if (clock) await told();
    throw new Error(`${error.message} The page said: ${wrong.join(" ") || "nothing"}. Not there: ${missing.join(", ") || "nothing"}`);
  });
await until(() => window.room, 120_000);
await page.evaluate(() => window.room.ready);
await until(() => ["on", "other", "failed"].includes(window.heard.at(-1)), 900_000);
const look = Math.round((Date.now() - opened) / 1000);
const state = await page.evaluate(() => window.heard.at(-1));
if (state !== "on") throw new Error(`The room did not take its light: ${state}. ${wrong.join(" ")}`);
// What the room mirrors comes in a little later, when its programs are made: no picture is taken before that.
await until(() => window.room.describe().photo.mirrored === 1, 900_000);
const mirrors = Math.round((Date.now() - opened) / 1000);
if (clock) await told();
if (view.set) await page.evaluate((options) => window.room.set(options), view.set);
const began = Date.now();
page.setDefaultTimeout(0);
mkdirSync(out, { recursive: true });
const written = (name, picture) => writeFileSync(path.join(out, `${name}.png`), Buffer.from(picture.split(",")[1], "base64"));
if (view.walk) {
  const { from, pictures = 6 } = view.walk;
  for (let i = 1; i <= pictures; i += 1) {
    const share = pictures > 1 ? (i - 1) / (pictures - 1) : 1;
    const pose = Object.fromEntries(Object.keys(view.pose).map((key) => [key, from[key] + (view.pose[key] - from[key]) * share]));
    written(`${view.name}-${i}`, await page.evaluate((where) => window.passing(where), pose));
  }
}
const { picture, samples } = await page.evaluate(([pose, most]) => window.take(pose, most), [view.walk ? null : view.pose, view.samples ?? 200]);
// A work that did not come hangs there grey, and the picture is worth nothing.
if (missing.length > 0) throw new Error(`Not there: ${[...new Set(missing)].join(", ")}`);
written(view.name, picture);
if (view.film) {
  const { pictures = 10, every = 1, from } = view.film;
  for (let i = 1; i <= pictures; i += 1)
    written(`${view.name}-film-${i}`, await page.evaluate(([seconds, pose, start, share, step]) => window.later(seconds, pose, start, share, step), [every, view.pose, from ?? null, (i - 1) / pictures, 1 / pictures]));
}
console.log(`${view.name}: the look was there after ${look} s and what it mirrors after ${mirrors} s, ${samples} pictures added up in ${Math.round((Date.now() - began) / 1000)} s${wrong.length ? `; the page said: ${wrong.join(" ")}` : ""}`);
if (clock) console.log(await alone(browser, page, view.only));
clearInterval(waits);
await browser.close();
server.close();
