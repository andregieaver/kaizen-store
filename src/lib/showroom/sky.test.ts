import { describe, expect, it } from "vitest";

import { ROOF_SUN } from "./options";
import { CLOUD_FORM, cloudForm, cloudPass, HEAP_TALL, SKY_CLOUDS } from "./sky";

/** The shader's `cloudForm`, read from its text and run here: the words the garden's shadows and the roof glass go by. */
function shaderForm(): (qx: number, qy: number, t: number) => number {
  const body = /float cloudForm\( vec2 q, float t \) \{([\s\S]*?)\n\}/.exec(CLOUD_FORM)?.[1];
  if (!body) throw new Error("the shader has no cloudForm");
  const words = body.replace(/float n/, "let n").replace(/\bsin\(/g, "Math.sin(").replace(/q\.x/g, "qx").replace(/q\.y/g, "qy");
  return new Function("qx", "qy", "t", words) as (qx: number, qy: number, t: number) => number;
}

describe("the sky's clouds (D1074)", () => {
  it("stand in the same places for the shader as for the code that dims the sun", () => {
    const drawn = shaderForm();
    for (let i = 0; i < 400; i += 1) {
      const [qx, qy, t] = [Math.sin(i * 12.9) * 40, Math.cos(i * 7.3) * 40, (i * 37) % 900];
      expect(drawn(qx, qy, t)).toBeCloseTo(cloudForm(qx, qy, t), 9);
    }
    expect(CLOUD_FORM).toContain("smoothstep( 0.56, 0.91, cloudForm( q, t ) )");
  });

  it("lets all the sun past open sky, and holds back no more than the clouds' share under one", () => {
    let least = 1;
    for (let i = 0; i < 2000; i += 1) {
      const pass = cloudPass(Math.sin(i * 3.1) * 60, Math.cos(i * 1.7) * 60, i, ROOF_SUN.cloud);
      expect(pass).toBeLessThanOrEqual(1);
      expect(pass).toBeGreaterThanOrEqual(1 - ROOF_SUN.cloud - 1e-9);
      least = Math.min(least, pass);
      expect(cloudPass(i, -i, i, 0)).toBe(1);
    }
    expect(least).toBeLessThan(1 - ROOF_SUN.cloud * 0.9);
  });

  it("form and fade where they stand: a place that drifts with the wind is clouded, then clear, then clouded", () => {
    // Before, a cloud only drifted: riding with the wind, a place under one stayed under it for good.
    let turned = 0;
    for (let place = 0; place < 60; place += 1) {
      const [qx, qy] = [Math.sin(place * 5.3) * 30, Math.cos(place * 2.9) * 30];
      let under = cloudForm(qx, qy, 0) > 0.7;
      let changes = 0;
      for (let t = 5; t <= 900; t += 5) {
        const now = cloudForm(qx, qy, t);
        if (under ? now < 0.5 : now > 0.7) {
          under = !under;
          changes += 1;
        }
      }
      if (changes >= 2) turned += 1;
    }
    // More than half of sixty places see it twice or more in a quarter of an hour.
    expect(turned).toBeGreaterThan(30);
  });

  it("open over the room with the sun out, and leave it out for most of a quarter of an hour", () => {
    const over = (clock: number) => cloudPass(-ROOF_SUN.wind[0] * clock * 0.085, -ROOF_SUN.wind[1] * clock * 0.085, clock, ROOF_SUN.cloud);
    // The room's own clock and the garden's both start at 108 seconds (room.ts, garden.ts).
    for (let clock = 108; clock <= 150; clock += 2) expect(over(clock)).toBe(1);
    let out = 0;
    for (let clock = 0; clock < 900; clock += 1) if (over(clock) === 1) out += 1;
    expect(out).toBeGreaterThan(450);
    expect(out).toBeLessThan(860);
  });

  it("are written without a backtick, which would end the shader's text", () => {
    expect(SKY_CLOUDS).not.toContain("`");
    for (const part of ["skyClouds", "skyHeap", "skyTurning", "cloudForm"]) expect(SKY_CLOUDS).toContain(part);
  });

  it("stand as tall as the code says, and ask how small a dot is only where every dot asks (D1076)", () => {
    // The heaps' height is written into the shader from the one number.
    expect(HEAP_TALL).toBeGreaterThan(60);
    expect(HEAP_TALL).toBeLessThan(400);
    expect(SKY_CLOUDS).toContain(`0.011 * ${HEAP_TALL.toFixed(1)}`);
    // fwidth is only defined where every dot of the screen gets to it: at the top of skyClouds, inside no branch and no loop, and in
    // none of the parts skyClouds calls from inside one.
    const from = SKY_CLOUDS.indexOf("vec3 skyClouds(");
    expect(from).toBeGreaterThan(0);
    expect(SKY_CLOUDS.slice(0, from)).not.toContain("fwidth");
    const body = SKY_CLOUDS.slice(from);
    let depth = 0;
    const asked: number[] = [];
    for (let i = 0; i < body.length; i += 1) {
      if (body[i] === "{") depth += 1;
      else if (body[i] === "}") depth -= 1;
      else if (body.startsWith("fwidth(", i)) asked.push(depth);
    }
    expect(asked.length).toBeGreaterThan(1);
    expect(asked.every((at) => at === 1)).toBe(true);
  });
});
