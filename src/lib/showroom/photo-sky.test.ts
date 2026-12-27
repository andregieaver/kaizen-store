import { describe, expect, it } from "vitest";
import * as THREE from "three";

import type { Piece } from "./light-map";
import { PANE_FRAGMENT } from "./glsl/sky";
import { photoLook } from "./photo-look";
import { openingOptions } from "./opening";
import type { MoodKey, SkylightKey } from "./options";
import { planFor } from "./photo-plan";
import { canSee, cloudsAt, roofSky, strays, straysIn, sunBy } from "./photo-sky";

const brightness = ([r, g, b]: readonly number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const lookOf = (mood: MoodKey, skylight: SkylightKey = "clear") => photoLook({ ...openingOptions({ works: [1, 2, 3] }), mood, skylight });

describe("the clouds over the photoreal room", () => {
  it("go by the clock on the wall, so who comes back finds them further on, and stand where it stands", () => {
    expect(cloudsAt(0)).toEqual({ drift: [0, -0, 0, -0], age: 0 });
    expect(cloudsAt(4000)).toEqual(cloudsAt(4000));
  });

  it("drift too slowly for one picture to jump to the next, the low ones faster than the high, and not the same way", () => {
    const [now, next] = [cloudsAt(50_000), cloudsAt(50_000 + 1 / 15)];
    // A tile is 2.6 heights of the clouds: a glance straight up at a screen 1000 dots high, half a radian tall, moves this many of its dots.
    const dots = (i: number) => Math.abs(next.drift[i] - now.drift[i]) * 2.6 * 2000;
    for (const i of [0, 1, 2, 3]) expect(dots(i)).toBeLessThan(1.5);
    const speed = (i: number) => Math.hypot(next.drift[i] - now.drift[i], next.drift[i + 1] - now.drift[i + 1]);
    expect(speed(0)).toBeGreaterThan(2 * speed(2));
    const [low, high] = [cloudsAt(1).drift.slice(0, 2), cloudsAt(1).drift.slice(2)].map((v) => Math.atan2(v[1], v[0]));
    expect(Math.abs(low - high)).toBeGreaterThan(0.3);
  });

  it("live long enough to be watched, and not so long that one only drifts by", () => {
    const life = 1 / (cloudsAt(1).age - cloudsAt(0).age);
    expect(life).toBeGreaterThan(40);
    expect(life).toBeLessThan(180);
  });
});

describe("the sun behind the clouds", () => {
  const visit = Array.from({ length: 4 * 3600 }, (_, since) => sunBy(since));
  const share = (which: (v: number) => boolean) => visit.filter(which).length / visit.length;

  it("is behind a thin one when a visitor comes in, and for more than a minute after", () => {
    for (const v of visit.slice(0, 75)) expect(Math.abs(v - 0.04)).toBeLessThan(0.02);
    // Whoever asked for stillness has it as it is at first, and a clock that was put back tells no other time.
    expect([sunBy(0), sunBy(-30)]).toEqual([0.04, 0.04]);
  });

  it("then comes out, and goes again: two thirds of the time it is veiled, and never gone", () => {
    expect(share((v) => v < 0.8)).toBeGreaterThan(0.6);
    expect(share((v) => v < 0.8)).toBeLessThan(0.74);
    expect(share((v) => v === 1)).toBeGreaterThan(0.18);
    expect(Math.min(...visit)).toBeGreaterThan(0.02);
    // The times that draw.mjs names for a picture with the sun out.
    expect([sunBy(95), sunBy(110), sunBy(135)]).toEqual([1, 1, 1]);
  });

  it("is out from the first moment in a garden photographed in the sun, and seldom goes", () => {
    const clear = Array.from({ length: 4 * 3600 }, (_, since) => sunBy(since, true));
    expect(clear.slice(0, 90).every((v) => v === 1)).toBe(true);
    expect(sunBy(-30, true)).toBe(1);
    expect(clear.filter((v) => v === 1).length / clear.length).toBeGreaterThan(0.6);
    expect(Math.min(...clear)).toBeLessThan(0.1);
    for (let k = 1; k < clear.length; k += 1) expect(Math.abs(clear[k] - clear[k - 1])).toBeLessThan(0.126);
    expect(straysIn(0, 1, true)).toBe(60);
  });

  it("is told at once, however long ago the clock says they came in", () => {
    const began = performance.now();
    expect(sunBy(1_798_108_000)).toBeGreaterThan(0.02);
    expect(performance.now() - began).toBeLessThan(200);
  });

  it("takes ten seconds and more over it", () => {
    for (let k = 1; k < visit.length; k += 1) if (Math.abs(visit[k] - visit[k - 1]) > 0.125) throw new Error(`${k}: from ${visit[k - 1]} to ${visit[k]} in a second`);
  });
});

describe("the finished picture of somebody who stands still", () => {
  /** An hour of it: each picture counts for one of so many, as `rest` in photo.ts adds them. */
  const stands = (phone: boolean) => {
    const { keeps, follow } = planFor(phone);
    const gap = follow(phone) / 1000;
    const told: { at: number; sun: number; held: number; following: boolean }[] = [];
    for (let [at, held, following] = [0, sunBy(0), false] as [number, number, boolean]; at < 3600; at += gap) {
      following = strays(held, sunBy(at), following);
      if (following) held += (sunBy(at) - held) / (keeps + 1);
      told.push({ at, sun: sunBy(at), held, following });
    }
    return told;
  };

  it.each([false, true])("has the sun come and go as it does behind the glass, a few seconds late and without a step (a phone: %s)", (phone) => {
    const told = stands(phone);
    for (const [i, { held }] of told.entries()) if (i > 0) expect(Math.abs(held - told[i - 1].held)).toBeLessThan(0.016);
    // Out for ten seconds and more it is there, and so it is gone again.
    const long = (sure: (sun: number) => boolean) => told.filter(({ at }, i) => told.slice(Math.max(0, i - 200), i + 1).every((one) => at - one.at > 12 || sure(one.sun)));
    expect(Math.min(...long((sun) => sun === 1).map(({ held }) => held))).toBeGreaterThan(0.9);
    expect(Math.max(...long((sun) => sun < 0.06).map(({ held }) => held))).toBeLessThan(0.14);
  });

  it("is left alone while the sun is behind a cloud, or out", () => {
    const told = stands(false);
    expect(told.filter(({ at }) => at < 75).some(({ following }) => following)).toBe(false);
    expect(told.filter(({ following }) => following).length / told.length).toBeLessThan(0.45);
  });

  it("is looked at again just when the sun is another one", () => {
    expect(straysIn(0, sunBy(0))).toBe(60);
    for (const since of [20, 40, 70, 74.5]) {
      const ahead = straysIn(since, sunBy(0));
      expect(strays(sunBy(0), sunBy(since + ahead), false)).toBe(ahead < 60);
      if (ahead > 0) expect(strays(sunBy(0), sunBy(since + ahead - 0.5), false)).toBe(false);
    }
  });
});

describe("the sky as the room's glass shows it", () => {
  it("is brighter than it shows in a mirror by day, and has the sun's afterglow only in the evening", () => {
    const [day, evening, night] = (["daylight", "evening", "spotlight"] as MoodKey[]).map((mood) => lookOf(mood));
    expect(day.bare).toBeGreaterThan(1);
    expect(day.afterglow).toEqual([0, 0, 0]);
    expect([evening.bare, night.bare]).toEqual([1, 1]);
    // Blue overhead, though no bluer than a photograph has it, and warm where the sun went; and at night far darker than at dusk, though never quite black.
    expect(evening.seenSky[2]).toBeGreaterThan(1.35 * evening.seenSky[0]);
    expect(evening.seenSky[2]).toBeLessThan(1.6 * evening.seenSky[0]);
    expect(evening.afterglow[0]).toBeGreaterThan(evening.afterglow[2]);
    expect(brightness(evening.seenSky)).toBeGreaterThan(8 * brightness(night.seenSky));
    expect(brightness(night.seenSky)).toBeGreaterThan(0);
  });

  it("is held back by day as a darker exposure laid into the picture would: the more the brighter it is, and never so far that a bright cloud comes out darker than a dull one", () => {
    const held = new Function("pow", "uShows", "c", `return ${PANE_FRAGMENT.match(/held = (pow\(.*\));/)![1]};`) as (pow: typeof Math.pow, uShows: number, c: { g: number }) => number;
    // In the camera's own measure, where 1.2 is a well lit white wall and all from 5 on is white alone.
    const shown = (b: number) => b * held(Math.pow, 1, { g: b });
    for (let b = 0.1; b < 40; b *= 1.1) expect(shown(1.1 * b)).toBeGreaterThan(shown(b));
    expect(shown(0.3) / 0.3).toBeGreaterThan(0.95);
    expect(shown(5)).toBeLessThan(2);
  });

  it("is darker through tinted glass at any hour", () => {
    for (const mood of ["daylight", "evening", "spotlight"] as MoodKey[]) {
      const [clear, tinted] = [lookOf(mood), lookOf(mood, "tinted")];
      expect(brightness(tinted.seenSky) / brightness(clear.seenSky)).toBeLessThan(0.45);
      expect(brightness(tinted.afterglow)).toBeLessThanOrEqual(0.45 * brightness(clear.afterglow));
      expect(tinted.bare).toBe(clear.bare);
    }
  });
});

describe("the roof's panes", () => {
  // Two rooms of 8 by 10 metres and 3.6 high, one behind the other, with a passage of 4 metres and 2.7 high between them.
  const walls: [number, number, number, number][] = [[-4, 4, -5, 5], [-4, 4, -19, -9]];
  const glass = (z: number): Piece => ({ o: [-1.5, 3.88, z - 3], u: [3, 0, 0], v: [0, 0, 6], stuff: "pane" }) as unknown as Piece;
  const roof = { roof: [[0, 0, 1.5, 3], [0, -14, 1.5, 3]] as [[number, number, number, number], [number, number, number, number]], panes: [1.2, 1.5] as [number, number], walls: walls as [(typeof walls)[0], (typeof walls)[0]] };
  const box = (z: number) => new THREE.Box3(new THREE.Vector3(-1.5, 3.88, z - 3), new THREE.Vector3(1.5, 3.88, z + 3));

  it("are seen from anywhere in their own room, and from the passage only while a look under its ceiling climbs to them", () => {
    expect(canSee([3, 1.6, -4], box(0), walls[0], 2.7)).toBe(true);
    expect(canSee([0, 1.6, -6], box(0), walls[0], 2.7)).toBe(true);
    // From the far end of the other room the glass is behind the wall over the passage.
    expect(canSee([0, 1.6, -18.5], box(0), walls[0], 2.7)).toBe(false);
    expect(canSee([0, 1.6, 4.5], box(-14), walls[1], 2.7)).toBe(false);
  });

  const at = (y: number, pitch: number) => {
    const camera = new THREE.PerspectiveCamera(50, 1.5, 0.05, 90);
    camera.position.set(0, y, 1);
    camera.rotation.set(pitch, 0, 0, "YXZ");
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    return camera;
  };
  const uniform = () => ({ value: new THREE.Vector3() }) as THREE.IUniform;
  const skyOf = () => {
    let drawn = 0;
    const sky = roofSky({ render: () => void (drawn += 1) } as never, { uOwn: { value: new THREE.Vector2(3, 8) }, uEye: uniform(), uSkyLit: uniform(), uAfter: uniform(), uSunLit: uniform(), uSunWay: uniform(), uHaze: uniform(), uHazy: uniform(), uUsual: uniform(), uShows: uniform(), uHeld: { value: 1 }, uGlazed: uniform() });
    sky.glaze([glass(0), glass(-14)], roof, 2.7);
    return { sky, drawn: () => drawn };
  };

  it("have nothing drawn for them while no pane is in the picture, so a phone rests", () => {
    const { sky } = skyOf();
    expect(sky.outside.seen(at(1.6, 1.2))).toBe(true);
    expect(sky.outside.seen(at(1.6, -0.5))).toBe(false);
  });

  it("move by day and at dusk once their clouds have come, and never at night", () => {
    const { sky } = skyOf();
    sky.uniforms.uSunLit.value.set(5, 5, 5);
    expect(sky.outside.moves()).toBe(false);
    sky.uniforms.uClouds.value = new THREE.Texture();
    expect(sky.outside.moves()).toBe(true);
    sky.uniforms.uSunLit.value.set(0, 0, 0);
    sky.uniforms.uAfter.value.set(...lookOf("evening").afterglow);
    expect(sky.outside.moves()).toBe(true);
    // Behind tinted glass and over the darkest walls, too (`works` in photo-look.ts goes no lower than the second), and at night over neither.
    for (const works of [1, 2 ** (-0.85 * 2.3)]) {
      sky.uniforms.uHeld.value = works;
      sky.uniforms.uAfter.value.set(...lookOf("evening", "tinted").afterglow).multiplyScalar(works);
      expect(sky.outside.moves()).toBe(true);
      sky.uniforms.uAfter.value.set(...lookOf("spotlight").afterglow).multiplyScalar(works);
      expect(sky.outside.moves()).toBe(false);
    }
  });

  it("know how long the panes of their own opening are, which the bars and the dust along them go by", () => {
    const { sky, drawn } = skyOf();
    const long: number[] = [];
    const camera = at(1.6, 1.2);
    sky.outside.seen(camera);
    sky.outside.draw(camera, null as never, 5);
    expect(drawn()).toBe(1);
    expect(sky.uniforms.uDrift.value.toArray()).toEqual(cloudsAt(5).drift);
    sky.sheets().forEach((geometry) => long.push(geometry.getAttribute("sized").getZ(0)));
    expect(long).toEqual([expect.closeTo(1.2, 5), expect.closeTo(1.5, 5)]);
  });
});
