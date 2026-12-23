// What the smoothness reading tells of the machine besides the walk's frames: the graphics card's name, and where
// the time of one picture goes when the garden is in it (`measure()` in `room.ts`). And how long a device takes
// over the photoreal look before anybody has seen it.
import * as THREE from "three";
import type { Garden } from "./garden";
import { SMOOTH_DRAW } from "./options";

/** The graphics card as the browser names it. */
export function cardName(renderer: THREE.WebGLRenderer) {
  const gl = renderer.getContext();
  const names = gl.getExtension("WEBGL_debug_renderer_info");
  return String(names ? gl.getParameter(names.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
}

/**
 * The quickest of a few pictures, in milliseconds. The first also readies all that it is drawn with, and does not count. One more tells enough of a
 * device that is quick, or far too slow: it holds the page still. Only one in between is asked again.
 */
export function quickestOf(renderer: THREE.WebGLRenderer, draw: () => void): number {
  const gl = renderer.getContext();
  const dot = new Uint8Array(4);
  let quickest = Infinity;
  for (let i = 0, spent = 0; i < 4 && quickest > 2 * SMOOTH_DRAW && spent < 250; i += 1) {
    const from = performance.now();
    draw();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
    if (i === 0) continue;
    const took = performance.now() - from;
    quickest = Math.min(quickest, took);
    spent += took;
  }
  return quickest;
}

/** The picture before the eye, drawn whole, then without the garden's leaves, birds and spray, then without the garden, each of them timed, in milliseconds. `show` puts the garden in the picture and takes it out; the caller puts back what was. */
export function timedParts(renderer: THREE.WebGLRenderer, garden: Garden, draw: () => void, show: (on: boolean) => void) {
  const gl = renderer.getContext();
  const dot = new Uint8Array(4);
  const once = () => {
    draw();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
  };
  const timed = () => {
    once();
    const start = performance.now();
    let count = 0;
    do {
      once();
      count += 1;
    } while (count < 5 && performance.now() - start < 250);
    return (performance.now() - start) / count;
  };
  const whole = timed();
  const many = garden.group.children.filter((child) => (child as THREE.InstancedMesh).isInstancedMesh && child.visible);
  for (const child of many) child.visible = false;
  const bare = timed();
  for (const child of many) child.visible = true;
  show(false);
  const room = timed();
  return { whole, garden: Math.max(0, whole - room), leaves: Math.max(0, whole - bare), room };
}
