import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { before, behindMirror, horizonOf, rangeOf } from "./mirrored-eye";

/**
 * The garden in a mirror floor or ceiling is drawn from an eye behind the mirror (D1080). What that eye sees has to lie just where the visitor sees
 * its mirror image, or the garden would not go on where the window's own frame does; and nothing under the floor may stand in its way.
 */

/** A visitor at (x, y, z) who looks to one side and down, or up. */
function visitor(x: number, y: number, z: number, yaw: number, pitch: number, aside = 0): THREE.PerspectiveCamera {
  const eye = new THREE.PerspectiveCamera(48, 1.5, 0.05, 480);
  eye.position.set(x, y, z);
  eye.rotation.set(pitch, yaw, 0, "YXZ");
  // The pictures at rest, and one that is drawn beside a drawer that stands open, are off their middle.
  eye.updateProjectionMatrix();
  eye.projectionMatrix.elements[8] += aside;
  eye.projectionMatrix.elements[9] += 0.6 * aside;
  eye.updateMatrixWorld();
  return eye;
}
const EYES = [visitor(-1.9, 1.62, 3.2, -0.75, -0.18), visitor(2, 1.62, -1, -1.4, -0.7, 0.3), visitor(0.4, 1.1, 0, 2.2, 0.5, -0.2)];
const PLACES = [new THREE.Vector3(12, 0.4, -3), new THREE.Vector3(30, 7, 14), new THREE.Vector3(9, 2.4, 0.2), new THREE.Vector3(-20, 1, -31)];
const at = (matrix: THREE.Matrix4, { x, y, z }: THREE.Vector3) => new THREE.Vector4(x, y, z, 1).applyMatrix4(matrix);

describe("the eye behind a mirror", () => {
  it.each([["the floor", 0, 1], ["the ceiling", 3.4, -1]] as const)("sees by way of %s what the visitor sees in it, upside down", (_, high, faces) => {
    const [to, sees] = [new THREE.PerspectiveCamera(), new THREE.Matrix4()];
    let seen = 0;
    for (const eye of EYES) {
      behindMirror(eye, high, faces, to, sees);
      const own = new THREE.Matrix4().multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
      for (const place of PLACES) {
        const there = at(own, new THREE.Vector3(place.x, 2 * high - place.y, place.z));
        const here = at(sees, place);
        expect(here.w).toBeCloseTo(there.w, 6);
        expect(here.x / here.w).toBeCloseTo(there.x / there.w, 6);
        expect(here.y / here.w).toBeCloseTo(-there.y / there.w, 6);
        // The picture itself is drawn by the matrix that cuts: it must put everything where the other says.
        const drawn = at(new THREE.Matrix4().multiplyMatrices(to.projectionMatrix, to.matrixWorldInverse), place);
        expect([drawn.x, drawn.y, drawn.w].map((v, i) => Math.abs(v - [here.x, here.y, here.w][i]) < 1e-6)).toEqual([true, true, true]);
        if (here.w > 0) seen += 1;
      }
    }
    expect(seen).toBeGreaterThan(3);
  });

  it("keeps the right hand on the right, so that surfaces are seen from the side they face", () => {
    const to = new THREE.PerspectiveCamera();
    behindMirror(EYES[1], 0, 1, to, new THREE.Matrix4());
    expect(to.matrixWorld.determinant()).toBeCloseTo(1, 6);
  });

  it("cuts away what lies behind the mirror, and nothing before it", () => {
    const to = new THREE.PerspectiveCamera();
    const inside = (place: THREE.Vector3) => {
      const { z, w } = at(new THREE.Matrix4().multiplyMatrices(to.projectionMatrix, to.matrixWorldInverse), place);
      return z >= -w && z <= w;
    };
    // Along lines of sight of that eye, just on either side of the glass and as far out as the garden's sky hangs.
    for (const [high, faces] of [[0, 1], [3.4, -1]] as const) for (const eye of EYES) {
      behindMirror(eye, high, faces, to, new THREE.Matrix4());
      for (const [u, v] of [[0, 0], [0.9, 0.9], [-0.9, 0.5], [0.4, -0.8]]) {
        const p = to.projectionMatrix.elements;
        const way = new THREE.Vector3((u + p[8]) / p[0], (v + p[9]) / p[5], -1).transformDirection(to.matrixWorld);
        if (way.y * faces < 0.02) continue; // this one never comes to the mirror
        const glass = (high - to.position.y) / way.y;
        const along = (by: number) => way.clone().multiplyScalar(by).add(to.position);
        expect(inside(along(glass * 0.98))).toBe(false);
        for (const by of [glass * 1.02, glass + 30, 440]) expect(inside(along(by))).toBe(true);
      }
    }
  });

  it("tells by the depth of a place how far off it is, though the mirror lies aslant before it, and the sky from all else", () => {
    const behind = [new THREE.PerspectiveCamera(), new THREE.PerspectiveCamera()];
    let [seen, skies] = [0, 0];
    for (const eye of EYES) {
      [0, 3.4].forEach((high, i) => behindMirror(eye, high, i === 0 ? 1 : -1, behind[i], new THREE.Matrix4()));
      for (const one of [eye, ...behind]) {
        const [x, y, z, w] = rangeOf(one.projectionMatrix.elements);
        for (const place of PLACES) {
          const there = at(new THREE.Matrix4().multiplyMatrices(one.projectionMatrix, one.matrixWorldInverse), place);
          if (there.w < 0.1 || Math.abs(there.z) > there.w) continue;
          const [a, b, deep] = [there.x, there.y, there.z].map((v) => (v / there.w) * 0.5 + 0.5);
          expect(w / (x * a + y * b + z + deep) / there.w).toBeCloseTo(1, 6);
          seen += 1;
        }
        // An eye that looks away from its mirror sees nothing by way of it, and nothing is drawn from there.
        if (w > 0) continue;
        skies += 1;
        // Where nothing was drawn the picture is as deep as can be: no nearer than the garden's sky, whichever way that is.
        for (const [a, b] of [[0, 0], [1, 0], [0.5, 0.5], [0, 1], [1, 1]]) expect(x * a + y * b + z + 1).toBeGreaterThan(w / 440);
      }
    }
    expect(seen).toBeGreaterThan(8);
    expect(skies).toBeGreaterThan(5);
  });

  it("has a piece right before it that fills all it sees", () => {
    const [to, matrix] = [new THREE.PerspectiveCamera(), new THREE.Matrix4()];
    for (const eye of EYES) {
      behindMirror(eye, 0, 1, to, new THREE.Matrix4());
      before(to, matrix);
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [0.3, -0.6]]) {
        const { x: a, y: b, w } = at(new THREE.Matrix4().multiplyMatrices(to.projectionMatrix, to.matrixWorldInverse), new THREE.Vector3(x, y, 0).applyMatrix4(matrix));
        expect([a, b, w].map((v, i) => Math.abs(v - [x, y, 1][i]) < 1e-6)).toEqual([true, true, true]);
      }
    }
  });

  it("knows its horizon, on either side of which the floor's garden and the ceiling's share one picture", () => {
    for (const eye of EYES) for (const [high, faces] of [[0, 1], [3.4, -1]] as const) {
      const [to, sees] = [new THREE.PerspectiveCamera(), new THREE.Matrix4()];
      behindMirror(eye, high, faces, to, sees);
      const line = horizonOf(to);
      const ahead = new THREE.Vector3(0, 0, -1).transformDirection(to.matrixWorld).setY(0).normalize();
      const level = at(sees, ahead.multiplyScalar(1e5).add(to.position));
      expect(line).toBeCloseTo(level.y / level.w, 3);
      // A window's foot and its head, wherever the visitor stands.
      for (const y of [0, 3.4]) {
        const place = at(sees, new THREE.Vector3(4.2, y, 1));
        if (place.w > 0.1 && Math.abs(y - high) < 3.41) expect(Math.sign(place.y / place.w - line) * faces).toBe(1);
      }
    }
  });
});
