import { mkdirSync, writeFileSync } from "node:fs";

// How long a room takes to open, and what takes the time: listens in on a page before it is opened (`listen`), and says it in words afterwards (`said`).
// The programs a graphics card is given are named by what sets them apart, the page's own work by its functions (from the browser's profile).
export async function listen(page) {
  await page.addInitScript(() => {
    const clock = { calls: {}, slow: [], programs: [], tasks: [] };
    window.clock = clock;
    new PerformanceObserver((list) => list.getEntries().forEach((task) => clock.tasks.push([Math.round(task.startTime), Math.round(task.duration)]))).observe({ type: "longtask", buffered: true });
    const gl = WebGL2RenderingContext.prototype;
    const { linkProgram, getProgramParameter, getAttachedShaders, getShaderSource } = gl;
    for (const name of Object.getOwnPropertyNames(gl)) {
      let own;
      try { own = gl[name]; } catch { continue; }
      if (typeof own !== "function" || name === "constructor") continue;
      gl[name] = function (...given) {
        const began = performance.now();
        const answer = own.apply(this, given);
        const took = performance.now() - began;
        const sum = (clock.calls[name] ??= [0, 0]);
        sum[0] += 1;
        sum[1] += took;
        if (took > 40) clock.slow.push([name, Math.round(began), Math.round(took)]);
        return answer;
      };
    }
    // What kind a shader is, is known from its making: asked for, the page would wait for the graphics card, and the clock would count itself.
    const kinds = new WeakMap();
    const { createShader } = gl;
    gl.createShader = function (kind) {
      const shader = createShader.call(this, kind);
      if (shader) kinds.set(shader, kind);
      return shader;
    };
    const counted = gl.linkProgram;
    gl.linkProgram = function (program) {
      const text = getAttachedShaders.call(this, program).map((shader) => getShaderSource.call(this, shader)).sort((a, b) => b.length - a.length)[0] ?? "";
      const words = [...text.matchAll(/^#define (\w+)\s*$/gm)].map((found) => found[1]).filter((word) => !/^(varying|attribute|USE_|HIGH|SHADER)/.test(word));
      const one = { texts: getAttachedShaders.call(this, program).map((shader) => [kinds.get(shader), getShaderSource.call(this, shader)]), name: `${/#define SHADER_NAME (.+)/.exec(text)?.[1] ?? ""} ${words.join(" ")}`.trim(), length: text.length, began: Math.round(performance.now()), done: 0 };
      clock.programs.push(one);
      const answer = counted.call(this, program);
      const look = () => {
        if (this.isContextLost() || getProgramParameter.call(this, program, 0x91b1) !== false) one.done = Math.round(performance.now());
        else setTimeout(look, 25);
      };
      setTimeout(look, 0);
      return answer;
    };
    void linkProgram;
  });
  const session = await page.context().newCDPSession(page);
  await session.send("Profiler.enable");
  await session.send("Profiler.setSamplingInterval", { interval: 1000 });
  await session.send("Profiler.start");
  return session;
}

export async function said(page, session) {
  const { profile } = await session.send("Profiler.stop");
  const own = new Map();
  const names = new Map(profile.nodes.map((node) => [node.id, `${node.callFrame.functionName || "(no name)"} ${node.callFrame.url.split("/").at(-1)}:${node.callFrame.lineNumber + 1}`]));
  profile.samples.forEach((id, i) => own.set(names.get(id), (own.get(names.get(id)) ?? 0) + profile.timeDeltas[i] / 1000));
  const clock = await page.evaluate(() => window.clock);
  const lines = [];
  lines.push("  programs (begun, ready after, letters, name):");
  for (const one of clock.programs.sort((a, b) => b.done - b.began - (a.done - a.began)).slice(0, 40)) lines.push(`    ${one.began} +${one.done - one.began} ${one.length} ${one.name.slice(0, 120)}`);
  lines.push(`  calls: ${Object.entries(clock.calls).sort((a, b) => b[1][1] - a[1][1]).slice(0, 14).map(([name, [times, ms]]) => `${name} ${times} x, ${Math.round(ms)} ms`).join("; ")}`);
  lines.push(`  slow calls: ${clock.slow.slice(0, 40).map(([name, at, ms]) => `${name} at ${at}: ${ms}`).join("; ")}`);
  lines.push(`  the page stood still: ${clock.tasks.filter(([, ms]) => ms > 100).map(([at, ms]) => `at ${at}: ${ms}`).join("; ")}`);
  lines.push("  the page's own work, ms:");
  for (const [name, ms] of [...own].sort((a, b) => b[1] - a[1]).slice(0, 30)) lines.push(`    ${Math.round(ms)} ${name}`);
  return lines.join("\n");
}

/**
 * How long each program of the page takes to be made by itself: one at a time on a page with nothing else, in a browser that keeps none of them
 * (`FRESH`), so what is slow is known by its name. The page itself is closed for that: its drawing would have a share in it. `only`: a word that has to
 * be in the program's text. Each is told as it is there: once a browser came to a stand here, and an hour later nobody could say over what.
 */
export async function alone(browser, page, only) {
  const within = async (work, what) => {
    let late;
    const over = new Promise((_, fail) => (late = setTimeout(() => fail(new Error(`${what}: no answer within two minutes`)), 120_000)));
    return Promise.race([work, over]).finally(() => clearTimeout(late));
  };
  const programs = await within(page.evaluate(() => window.clock.programs.map(({ texts, name, length, began, done }) => ({ texts, name, length, began, done }))), "the page's programs");
  await within(page.close(), "closing the page");
  const empty = await within(browser.newPage(), "an empty page");
  console.log("  each program by itself, ms (begun in the page, and ready there after):");
  const told = new Set();
  for (const { texts, name, length, began: from, done } of programs.sort((a, b) => b.length - a.length)) {
    const key = JSON.stringify(texts);
    if (told.has(key) || (only && !key.includes(only))) continue;
    told.add(key);
    const heart = texts.map(([, text]) => text).sort((a, b) => b.length - a.length)[0];
    const says = name || [...heart.matchAll(/^#define (\w+)/gm)].map((found) => found[1]).slice(0, 6).join(" ") || /uniform \w+ (\w+)/.exec(heart)?.[1] || "";
    const [ms, passed] = await within(empty.evaluate((given) => {
      window.gl ??= document.createElement("canvas").getContext("webgl2");
      for (const word of window.gl.getSupportedExtensions()) window.gl.getExtension(word);
      const began = performance.now();
      const program = window.gl.createProgram();
      for (const [kind, text] of given) {
        const shader = window.gl.createShader(kind);
        window.gl.shaderSource(shader, text);
        window.gl.compileShader(shader);
        window.gl.attachShader(program, shader);
      }
      window.gl.linkProgram(program);
      const made = window.gl.getProgramParameter(program, 0x8b82);
      const took = `${Math.round(performance.now() - began)}${made ? "" : ` NOT MADE: ${window.gl.getProgramInfoLog(program)}`}`;
      // What the browser hands on to the system's own compiler: on Windows HLSL, on a Mac Metal's language.
      const tells = window.gl.getExtension("WEBGL_debug_shaders");
      return [took, window.gl.getAttachedShaders(program).map((shader) => tells?.getTranslatedShaderSource(shader) ?? "").sort((a, b) => b.length - a.length)[0]];
    }, texts), says);
    console.log(`    ${ms}  (${from} +${done - from}, ${length} letters) ${says}`);
    if (length > 60_000) {
      const file = `${told.size}-${says.replaceAll(/\W+/g, "-").slice(0, 90)}`;
      mkdirSync("drawn/programs", { recursive: true });
      writeFileSync(`drawn/programs/${file}.txt`, passed);
      writeFileSync(`drawn/programs/${file}.glsl`, heart);
    }
  }
}
export const FRESH = ["--disable-gpu-program-cache", "--disable-gpu-shader-disk-cache"];
