import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { arrival } from "./arrival";
import { closer, STEEPEST } from "./gait";
import { FRAMES, HANGING, lensFor, outerSize, planHanging, workAt } from "./hanging";
import type { Eye } from "./options";
import { pointerInput } from "./pointer";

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

  /** A visitor who has just come in to so many prints, and what the wheel or two fingers make of their look; `works`: how much of the page works fill then, in hundredths. */
  function comesIn(count: number, w: number, h: number) {
    const plan = planHanging(Array(count).fill(outerSize(0.467, 0.7, FRAMES.black))), fov = lensFor(w, h);
    const eye: Eye = { ...arrival(plan, { width: w, height: h, focal: h / 2 / Math.tan((fov * Math.PI) / 360) }), y: HANGING.eyeHeight, zoom: 1, ox: 0, oy: 18 };
    const camera = new THREE.PerspectiveCamera(fov, w / h, 0.05, 60), heard = new Map<string, (event: object) => void>(), none = () => undefined;
    camera.rotation.order = "YXZ";
    const placeCamera = () => {
      camera.position.set(eye.x, eye.y, eye.z);
      camera.rotation.set(eye.pitch, eye.yaw, 0);
      camera.zoom = eye.zoom;
      camera.setViewOffset(w, h, -eye.ox, -eye.oy, w, h);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    };
    placeCamera();
    const canvas = { style: {}, addEventListener: (name: string, does: (event: object) => void) => heard.set(name, does), getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h }) };
    pointerInput(canvas as unknown as HTMLCanvasElement, {
      camera, eye, view: { h, fov }, ringMesh: new THREE.Object3D(), ringMat: new THREE.Material(), plan: () => plan, label: () => ({ x: 9, y: 0, w: 0, h: 0 }), gliding: () => false, flashing: () => false,
      stopGlide: none, placeCamera, invalidate: none, focus: none, walkTo: none, stepBack: none, letGo: none,
    });
    const works = () => {
      let on = 0;
      for (let i = 0; i < 40; i += 1) for (let j = 0; j < 25; j += 1) {
        const ray = new THREE.Vector3((i + 0.5) / 20 - 1, (j + 0.5) / 12.5 - 1, 0.5).unproject(camera).sub(camera.position);
        if (workAt(plan, camera.position, ray, 0)) on += 1;
      }
      return on / 10;
    };
    const tell = (name: string, event: object) => heard.get(name)!({ type: name, preventDefault: none, ...event });
    return { eye, works, tell };
  }

  it("brings the works nearer from the first view, though the middle of the page is wall over them", () => {
    // Not in a room of two or three, where the nearest may hang half a page off: there one has to point at it.
    for (const [w, h] of [[1440, 900], [1366, 650], [1180, 820]]) for (const count of [5, 7, 12]) {
      const name = `${count} works, ${w} by ${h}`;
      const wheel = comesIn(count, w, h), before = wheel.works(), { yaw, pitch } = wheel.eye;
      for (let notch = 0; notch < 10; notch += 1) wheel.tell("wheel", { clientX: w / 2, clientY: h / 2, deltaY: -100 });
      expect(wheel.eye.zoom, name).toBe(4);
      expect(wheel.works(), name).toBeGreaterThan(before);
      for (let notch = 0; notch < 12; notch += 1) wheel.tell("wheel", { clientX: w / 2, clientY: h / 2, deltaY: 100 });
      // Back again they look nearly as they did: at most twelve degrees nearer to what they closed in on.
      expect(wheel.eye.zoom, name).toBe(1);
      expect(Math.hypot(wheel.eye.yaw - yaw, wheel.eye.pitch - pitch), name).toBeLessThan(0.21);
      const fingers = comesIn(count, w, h);
      const at = (pointerId: number, off: number) => ({ pointerId, pointerType: "touch", clientX: w / 2 + off, clientY: h / 2 });
      fingers.tell("pointerdown", at(1, -40));
      fingers.tell("pointerdown", at(2, 40));
      for (let off = 40; off <= 160; off += 10) for (const id of [1, 2]) fingers.tell("pointermove", at(id, id === 1 ? -off : off));
      expect(fingers.works(), name).toBeGreaterThan(before);
    }
  });
});
