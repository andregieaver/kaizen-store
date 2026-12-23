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
    const counted = gl.linkProgram;
    gl.linkProgram = function (program) {
      const text = getAttachedShaders.call(this, program).map((shader) => getShaderSource.call(this, shader)).sort((a, b) => b.length - a.length)[0] ?? "";
      const words = [...text.matchAll(/^#define (\w+)\s*$/gm)].map((found) => found[1]).filter((word) => !/^(varying|attribute|USE_|HIGH|SHADER)/.test(word));
      const one = { name: `${/#define SHADER_NAME (.+)/.exec(text)?.[1] ?? ""} ${words.join(" ")}`.trim(), length: text.length, began: Math.round(performance.now()), done: 0 };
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
