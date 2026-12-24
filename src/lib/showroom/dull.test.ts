import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { DULL, PRESSES, waysFrom } from "./glsl/dull";
import { TALL } from "./glsl/floor";
import { COATED } from "./photo-look";

/** The shader's own words for how much a rough surface sends on, as a sum that can be done here: it is written in plain numbers only. */
const sends = (() => {
  const body = DULL.slice(DULL.indexOf("float sends("));
  const words = body.slice(body.indexOf("{") + 1, body.indexOf("\n}")).replaceAll("float ", "let ").replaceAll("pow(", "Math.pow(");
  return new Function("f0", "rough", "c", words) as (f0: number, rough: number, c: number) => number;
})();

/**
 * What the rays of a picture at rest bring home of an even light all round, one by one as `facet()` in `photo-shaders.ts` deals them out.
 * tall: how many times further than aside they stray up and down (`TALL` in `glsl/floor.ts`).
 */
function found(f0: number, rough: number, c: number, tall: number): number {
  const a = rough * rough;
  const up_ = a * tall;
  const long = Math.hypot(up_ * Math.sqrt(1 - c * c), c);
  const [hx, hz] = [(up_ * Math.sqrt(1 - c * c)) / long, c / long];
  let sum = 0;
  const many = 20000;
  for (let i = 0; i < many; i += 1) {
    const [q, turn] = [Math.sqrt((i + 0.5) / many), 2 * Math.PI * ((i * 0.6180339887) % 1)];
    const s = 0.5 * (1 + hz);
    const t1 = q * Math.cos(turn);
    const t2 = (1 - s) * Math.sqrt(1 - t1 * t1) + s * q * Math.sin(turn);
    const up = Math.sqrt(Math.max(0, 1 - t1 * t1 - t2 * t2));
    // The two ways aside from the leaning mirror are (0, 1, 0) and (-hz, 0, hx).
    const n = [up_ * (up * hx - t2 * hz), a * t1, Math.max(0, up * hz + t2 * hx)];
    const size = Math.hypot(...n);
    const met = (n[0] * Math.sqrt(1 - c * c) + n[2] * c) / size;
    const out = (2 * met * n[2]) / size - c;
    if (out <= 0) continue;
    const [along, across] = [(2 * met * n[0]) / size - Math.sqrt(1 - c * c), (2 * met * n[1]) / size];
    sum += ((f0 + (1 - f0) * (1 - met) ** 5) * 2 * out) / (out + Math.sqrt(out * out + (up_ * along) ** 2 + (a * across) ** 2));
  }
  return sum / many;
}

describe("a dull mirror on the move", () => {
  it("sends on as much of the light as its rays do at rest, whatever it is made of and wherever it is seen from", () => {
    for (const tall of new Set(Object.values(TALL))) {
      for (const rough of [0.05, 0.1, 0.2, 0.3, 0.42, 0.55, 0.62, 0.9]) {
        for (const c of [0.08, 0.15, 0.25, 0.4, 0.6, 0.9]) {
          const [quick, true_] = [sends(0.04, rough * Math.sqrt(tall), c), found(0.04, rough, c, tall)];
          expect(Math.abs(quick - true_), `rough ${rough}, ${tall} times upright, seen at ${c}: ${quick.toFixed(3)} for ${true_.toFixed(3)}`).toBeLessThan(0.012 + 0.09 * true_);
        }
      }
    }
  });

  it("adds up what a mirror floor shows as its pictures at rest are added up: a window's bar before a bright garden is no paler", () => {
    const [pressed, released] = [(c: number, by = 1) => c / (1 + by * c), (c: number, by = 1) => c / (1 - by * c)];
    // The stone's own light, and a dot that is half bar, half garden. At rest each look is the whole floor there, pressed (glsl/film.ts).
    const [stone, bar] = [0.2, 0.05];
    for (const coat of [COATED.mirrors, 0.45, 0.6]) {
      for (const garden of [1.5, 4, 12]) {
        const rest = released((pressed(stone + coat * bar) + pressed(stone + coat * garden)) / 2);
        const walk = stone + coat * released((pressed(bar, PRESSES) + pressed(garden, PRESSES)) / 2, PRESSES);
        expect(Math.abs(walk / rest - 1), `${coat} of ${garden}`).toBeLessThan(0.15);
        // As light itself adds up the bar would be all but gone.
        if (garden > 2) expect((stone + (coat * (bar + garden)) / 2) / rest).toBeGreaterThan(1.3);
      }
    }
  });

  it("is gathered along the ways the camera looks: every place in the room lies on the way to where it is seen", () => {
    const camera = new THREE.PerspectiveCamera(50, 1.5, 0.05, 90);
    camera.rotation.order = "YXZ";
    for (const [x, z, yaw, pitch, aspect, aside] of [[1.6, 2.6, 0.5, -0.1, 1.5, 0], [-2, -3, 2.4, 0.3, 0.45, 0], [0, 1, -1.2, -0.6, 1, 60]]) {
      camera.aspect = aspect;
      camera.position.set(x, 1.5, z);
      camera.rotation.set(pitch, yaw, 0);
      if (aside) camera.setViewOffset(600, 400, aside, -20, 600, 400);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const ways = waysFrom(camera.projectionMatrix.elements, camera.matrixWorld.elements);
      for (const [u, v, far] of [[0, 0, 3], [0.8, -0.7, 5], [-0.95, 0.4, 0.7]]) {
        const place = new THREE.Vector3(u, v, 0.5).unproject(camera).sub(camera.position).setLength(far);
        const way = new THREE.Vector3(...[0, 1, 2].map((row) => ways[row * 3] * u + ways[row * 3 + 1] * v + ways[row * 3 + 2]));
        expect(way.normalize().distanceTo(place.normalize())).toBeLessThan(1e-4);
      }
    }
  });
});
