import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { HANGING } from "./hanging";
import type { Eye } from "./options";
import { closer, STEEPEST } from "./pointer";

const PAGE = { w: 1440, h: 900, fov: 60 };
const COMES_IN: Eye = { x: 0, y: HANGING.eyeHeight, z: 2.6, yaw: 0.7, pitch: 0.13, zoom: 1, ox: 0, oy: -20 };

/** Where on the page a place in the room is, as room.ts sets the camera. */
function onPage(eye: Eye, at: THREE.Vector3): [number, number] {
  const camera = new THREE.PerspectiveCamera(PAGE.fov, PAGE.w / PAGE.h, 0.05, 60);
  camera.rotation.order = "YXZ";
  camera.position.set(eye.x, eye.y, eye.z);
  camera.rotation.set(eye.pitch, eye.yaw, 0);
  camera.zoom = eye.zoom;
  camera.setViewOffset(PAGE.w, PAGE.h, -eye.ox, -eye.oy, PAGE.w, PAGE.h);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const { x, y } = at.clone().project(camera);
  return [((x + 1) / 2) * PAGE.w, ((1 - y) / 2) * PAGE.h];
}

describe("closing in with the wheel or two fingers", () => {
  it("keeps what lies under the finger or the mouse where it is", () => {
    // The middle of a work on the wall beside the corner a visitor comes in looking at, and one on the other.
    for (const work of [new THREE.Vector3(-1.2, 1.5, -3.7), new THREE.Vector3(-3.2, 1.5, -1)]) {
      let eye = COMES_IN;
      const [x, y] = onPage(eye, work);
      expect(x > 0 && x < PAGE.w && y > PAGE.h / 2 && y < PAGE.h).toBe(true);
      for (let notch = 0; notch < 10; notch += 1) eye = { ...eye, ...closer(eye, PAGE, x - PAGE.w / 2 - eye.ox, y - PAGE.h / 2 - eye.oy, eye.zoom * Math.exp(0.15)) };
      expect(eye.zoom).toBe(4);
      const [u, v] = onPage(eye, work);
      expect(Math.hypot(u - x, v - y)).toBeLessThan(40);
      // Back again they look as they did.
      for (let notch = 0; notch < 10; notch += 1) eye = { ...eye, ...closer(eye, PAGE, x - PAGE.w / 2 - eye.ox, y - PAGE.h / 2 - eye.oy, eye.zoom * Math.exp(-0.15)) };
      expect([eye.zoom, eye.yaw, eye.pitch].map((n) => +n.toFixed(6))).toEqual([1, COMES_IN.yaw, COMES_IN.pitch]);
    }
  });

  it("turns nobody who closes in on the middle, and nobody on their head", () => {
    expect(closer(COMES_IN, PAGE, 0, 0, 2.5)).toEqual({ yaw: COMES_IN.yaw, pitch: COMES_IN.pitch, zoom: 2.5 });
    expect(closer({ ...COMES_IN, pitch: STEEPEST }, PAGE, 0, -440, 4).pitch).toBe(STEEPEST);
  });
});
