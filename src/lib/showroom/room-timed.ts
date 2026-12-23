// What the smoothness reading tells of the machine besides the walk's frames: the graphics card's name, and where
// the time of one picture goes when the garden is in it.
// Used by `room.ts` (`measure()`).
import * as THREE from "three";
import type { Garden } from "./garden";

/** The graphics card as the browser names it. */
export function cardName(renderer: THREE.WebGLRenderer) {
  const gl = renderer.getContext();
  const names = gl.getExtension("WEBGL_debug_renderer_info");
  return String(names ? gl.getParameter(names.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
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
