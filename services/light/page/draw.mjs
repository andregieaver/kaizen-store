// draw.mjs <page's folder> <views.json> <number of the view> <out folder> : draws one view of a room and writes <its name>.png. A view:
// { name, room, pose: { x, z, yaw, pitch }, more?, set?, size?: [1200, 800], scale?: 2, samples?: 200, at?: 40000 | "now", angle?: "d3d11", clock?: true, calm?: true, quiet?: true, only?: "GLOSS", walk?: { from: { x, z, yaw, pitch }, pictures?: 6 }, strolls?: 12, rested?: true,
// film?: { pictures?: 10, every?: 1, from? }, visits?: "a" }.
// With `walk` the visitor comes to the pose from there: each picture on the way is written as it is seen on the move (<its name>-1.png and on, the last
// of them from the pose itself), and then the one at rest. With `strolls` they walk to and fro between the two for so many seconds first, and how that went is said. With `film` the clock goes on, `every` seconds from picture to picture (<its name>-film-1.png and on): what somebody sees who stays
// there while the clouds pass, or, `from` somewhere, on the way to the pose, with the sun coming and going as it does for them. Views with the same `visits` are
// visits of one and the same visitor: their browser keeps what it kept, each is timed from its opening, and none has a pose of its own. Drawn without a graphics card, so minutes a view. On Windows the browser hands the shaders
// to Direct3D and on a Mac to Metal, as it does on visitors' own machines: how long they take to be made there is said for each view.
import { createReadStream, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import os from "node:os";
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
}).listen(view.visits ? 8123 : 0);
// Mesa's renderer would else read a texture between two of its dots in 256 steps alone, where every graphics card knows many more: the light, which is stored in
// stops, lay on the walls in pale rectangles.
const env = { ...process.env, GALLIVM_PERF: "no_aos_sampling" };
const starts = { ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: "chrome" }), env, args: [`--use-angle=${view.angle ?? { win32: "d3d11-warp", darwin: "metal" }[process.platform] ?? "swiftshader"}`, "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", ...(view.clock && !view.visits ? FRESH : [])] };
const browser = await (view.visits ? chromium.launchPersistentContext(path.join(os.tmpdir(), `visitor-${view.visits}`), { ...starts, viewport: { width, height } }) : chromium.launch(starts));
const page = await browser.newPage(...(view.visits ? [] : [{ viewport: { width, height }, deviceScaleFactor: view.scale ?? 1 }]));
const wrong = [];
page.on("pageerror", (error) => wrong.push(error.message));
page.on("console", (message) => message.type() === "error" && wrong.push(message.text()));
const more = JSON.stringify({ ...(view.scale > 1 ? {} : { quality: "low" }), ...view.more });
const clock = view.clock ? await listen(page) : null;
// Every picture at the same time of the clock (`at`, in seconds), so that two of them differ by nothing but what was changed: the clouds are where they were. The visitor came
// in at 40,000: a thin one is before the sun, as it is then for everybody (photo-sky.ts, sunBy). From 40,095 to 40,135 it is out. "now" is the clock as it goes, for how long things
// take: what costs a visitor time by their own clock once went unseen here, by lamplight.
if (view.at !== "now")
  await page.addInitScript((at) => {
    window.past = 0; // so many seconds later it is by now (`film`)
    Date.now = () => (at + window.past) * 1000;
    Object.defineProperty(performance, "timeOrigin", { get: () => 40_000_000 - performance.now() });
  }, view.at ?? 40_000);
// A browser that cannot say when a program is done (Firefox) has them made one at a time. `quiet` makes this one such a browser.
if (view.quiet)
  await page.addInitScript(() => {
    const { getExtension } = WebGL2RenderingContext.prototype;
    WebGL2RenderingContext.prototype.getExtension = function (name) {
      return name === "KHR_parallel_shader_compile" ? null : getExtension.call(this, name);
    };
  });
// When a picture of the look at rest is there, as the page has it: the first one, and then as many as the view asks for.
await page.addInitScript(() => {
  window.rests = {};
  const look = setInterval(() => {
    const photo = window.room?.describe().photo;
    if (photo?.mirrored === 1) window.rests.mirrored ??= Math.round(performance.now());
    for (const n of [1, 8, 48]) if (photo?.samples >= n) window.rests[n] ??= Math.round(performance.now());
    if (window.rests[48]) clearInterval(look);
  }, 50);
});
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
page.setDefaultTimeout(0);
if (view.strolls) {
  // How a walk goes by itself, and not beside the last programs that are still being made.
  if (view.rested) await until(() => window.room.describe().photo.samples >= 8, 900_000);
  const went = await page.evaluate(async ([from, to, seconds]) => {
    const gaps = [], sizes = {}, until = performance.now() + seconds * 1000, own = WebGL2RenderingContext.prototype, { viewport } = own;
    // How many dots a picture of the walk has goes by how it goes: the room says nothing of it, but the graphics card is told.
    own.viewport = function (x, y, w, h) {
      sizes[`${w}x${h}`] = (sizes[`${w}x${h}`] ?? 0) + 1;
      return viewport.call(this, x, y, w, h);
    };
    let last = performance.now(), going = true;
    const beat = (now) => {
      gaps.push(now - last);
      last = now;
      if (going) requestAnimationFrame(beat);
    };
    requestAnimationFrame(beat);
    for (let there = false; performance.now() < until; there = !there) await window.room.stand(there ? to : from, { length: 2500 });
    going = false;
    own.viewport = viewport;
    gaps.sort((a, b) => a - b);
    const { level, photo } = window.room.describe();
    return { pictures: gaps.length, each: [0.5, 0.99, 1].map((share) => Math.round(gaps[Math.ceil(share * gaps.length) - 1] * 10) / 10), level, photo, sizes: Object.entries(sizes).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([size, times]) => `${size} ${times} x`).join(", ") };
  }, [view.walk.from, view.pose, view.strolls]);
  console.log(`${view.name}: walked for ${view.strolls} s at the step "${went.level}": ${went.pictures} pictures, ${went.each[0]} ms from one to the next in the middle, ${went.each[1]} at the slowest of a hundred, ${went.each[2]} at the longest; drawn at ${went.sizes}; ${JSON.stringify(went.photo)}`);
}
const began = Date.now();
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
const { picture, samples } = await page.evaluate(([pose, most]) => window.take(pose, most), [view.walk ? null : (view.pose ?? null), view.samples ?? 200]);
// A work that did not come hangs there grey, and the picture is worth nothing.
if (missing.length > 0) throw new Error(`Not there: ${[...new Set(missing)].join(", ")}`);
written(view.name, picture);
if (view.film) {
  const { pictures = 10, every = 1, from } = view.film;
  for (let i = 1; i <= pictures; i += 1)
    written(`${view.name}-film-${i}`, await page.evaluate(([seconds, pose, start, share, step]) => window.later(seconds, pose, start, share, step), [every, view.pose, from ?? null, (i - 1) / pictures, 1 / pictures]));
}
console.log(`${view.name}: the look was there after ${look} s and what it mirrors after ${mirrors} s, ${samples} pictures added up in ${Math.round((Date.now() - began) / 1000)} s${wrong.length ? `; the page said: ${wrong.join(" ")}` : ""}`);
if (view.visits) console.log(`${view.name}: from the opening, ms: ${JSON.stringify(await page.evaluate(() => ({ ...Object.fromEntries(window.when), ...window.rests })))}`);
else if (clock) console.log(await alone(browser, page, view.only).catch((error) => `  ${error.message}`));
clearInterval(waits);
// The picture is written: a browser that does not close keeps nobody from the next one.
await Promise.race([browser.close(), new Promise((go) => setTimeout(go, 20_000))]);
process.exit(0);
