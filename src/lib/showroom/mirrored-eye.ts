// The eye behind a mirror (D1080): what a mirror floor or a mirror ceiling shows is what an eye sees that is as far behind the glass as the
// visitor's is before it, upside down. `photo-garden.ts` draws the garden from there, so that it is as sharp in the floor as in the window.

import * as THREE from "three";

import { waysFrom } from "./glsl/dull";

const turned = new THREE.Matrix4();
const cut = new THREE.Vector4();
const far = new THREE.Vector4();

/**
 * Puts `to` behind a mirror that lies `high` metres over the floor and faces up (1: the floor) or down (-1: the ceiling). `sees` becomes where in
 * its picture a place is, as `projectionMatrix * matrixWorldInverse` tells it for any eye. What lies on its own side of the mirror is cut away, or
 * it would look up at the garden through the ground.
 */
export function behindMirror(eye: THREE.PerspectiveCamera, high: number, faces: 1 | -1, to: THREE.PerspectiveCamera, sees: THREE.Matrix4): void {
  eye.updateMatrixWorld();
  const e = eye.matrixWorld.elements;
  // A mirrored eye has its right hand on the left, and every surface would be seen from behind: this one stands on its head instead.
  turned.set(e[0], -e[4], e[8], 0, -e[1], e[5], -e[9], 0, e[2], -e[6], e[10], 0, 0, 0, 0, 1);
  to.position.set(e[12], 2 * high - e[13], e[14]);
  to.quaternion.setFromRotationMatrix(turned);
  to.layers.mask = eye.layers.mask;
  to.updateMatrixWorld(true);
  const p = to.projectionMatrix.copy(eye.projectionMatrix).elements;
  p[9] *= -1;
  sees.multiplyMatrices(to.projectionMatrix, to.matrixWorldInverse);
  // The near end of what it sees is the mirror itself, aslant as it lies (Lengyel, Oblique View Frustum Depth Projection and Clipping).
  const v = to.matrixWorldInverse.elements;
  cut.set(faces * v[4], faces * v[5], faces * v[6], faces * (to.position.y - high));
  far.set((Math.sign(cut.x) + p[8]) / p[0], (Math.sign(cut.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
  cut.multiplyScalar(2 / cut.dot(far));
  [p[2], p[6], p[10], p[14]] = [cut.x, cut.y, cut.z + 1, cut.w];
  to.projectionMatrixInverse.copy(to.projectionMatrix).invert();
}

/** Where the horizon runs in the picture of an eye whose head is not on one side: -1 is its foot and 1 its top. */
export function horizonOf(eye: THREE.PerspectiveCamera): number {
  const [m, p] = [eye.matrixWorld.elements, eye.projectionMatrix.elements];
  // Straight ahead, but level: how far up and how far ahead of the eye that is.
  const level = Math.max(Math.hypot(m[8], m[10]), 1e-3);
  return (p[5] * m[9]) / level - p[9];
}

/**
 * How far ahead of an eye a place lies, from where in its picture it is seen (`at`, 0 to 1 each way) and how deep there: w / (x * at.x + y * at.y +
 * z + depth). An eye behind a mirror measures depth from the mirror, which lies aslant before it: so where in the picture it is counts too. What is
 * deeper than anything can lie comes out at nought or more under the line, and is the sky.
 */
export function rangeOf(p: ArrayLike<number>): [number, number, number, number] {
  const [x, y] = [p[2] / p[0], p[6] / p[5]];
  return [-x, -y, (p[10] - 1 - x * (p[8] - 1) - y * (p[9] - 1)) / 2, p[14] / 2];
}

/** Sets a flat piece whose corners are at 1 and -1 each way a metre before an eye, where it fills all that eye sees. */
export function before(eye: THREE.PerspectiveCamera, to: THREE.Matrix4): void {
  const [w, m] = [waysFrom(eye.projectionMatrix.elements, eye.matrixWorld.elements), eye.matrixWorld.elements];
  to.set(w[0], w[1], 0, w[2] + m[12], w[3], w[4], 0, w[5] + m[13], w[6], w[7], 0, w[8] + m[14], 0, 0, 0, 1);
}
