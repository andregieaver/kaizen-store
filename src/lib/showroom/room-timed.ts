// What the smoothness reading tells (`measure()` in `room.ts`): how a walk's pictures followed one another, the graphics card's name,
// and where the time of one picture goes when the garden is in it. And how long a device takes
// over the photoreal look before anybody has seen it, and whether it has a graphics card at all.
import * as THREE from "three";
import type { Garden } from "./garden";
import { SMOOTH_DRAW } from "./options";

/**
 * How long after the one before each picture comes, in milliseconds, while they follow one another. `rests`: none follows for now, and the next one is a first again (0). So it is after the
 * page was hidden: a browser draws nothing for a page nobody sees, and what passed then is no picture's doing.
 */
export function pictureClock(page: Pick<Document, "addEventListener" | "removeEventListener"> = document) {
  let last = 0;
  const rests = () => void (last = 0);
  page.addEventListener("visibilitychange", rests);
  return {
    next(now: number) {
      const gap = last ? now - last : 0;
      last = now;
      return gap;
    },
    rests,
    dispose: () => page.removeEventListener("visibilitychange", rests),
  };
}

/**
 * How smooth a walk was, by the time from each of its pictures to the next: how many came in a second, and how long the usual one took, the slowest of twenty, and the slowest of all. Every one counts,
 * however long it took: a slow device draws two or three in a blink and then none for a second, and by the short ones alone it would be told as quick.
 */
export function smoothness(gaps: readonly number[]) {
  const frames = [...gaps].sort((a, b) => a - b);
  const part = (share: number) => frames[Math.min(frames.length - 1, Math.floor(share * frames.length))] ?? 0;
  const total = frames.reduce((sum, gap) => sum + gap, 0);
  return { frames: frames.length, average: total ? (1000 * frames.length) / total : 0, usual: part(0.5), slow: part(0.95), slowest: part(1) };
}

/** The graphics card as the browser names it. */
export function cardName(renderer: THREE.WebGLRenderer) {
  const gl = renderer.getContext();
  const names = gl.getExtension("WEBGL_debug_renderer_info");
  return String(names ? gl.getParameter(names.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
}

/**
 * The quickest of a few pictures, in milliseconds. The first also readies all that it is drawn with, and does not count. One more tells enough of a
 * device that is quick (`enough`), or far too slow: it holds the page still. Only one in between is asked again. `most`: for how long, in all.
 */
export function quickestOf(renderer: THREE.WebGLRenderer, draw: () => void, enough = 2 * SMOOTH_DRAW, most = 250): number {
  const gl = renderer.getContext();
  const dot = new Uint8Array(4);
  let quickest = Infinity;
  for (let i = 0, spent = 0; i < 4 && quickest > enough && spent < most; i += 1) {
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

/** A small picture that is nothing but looks into another one: so many dots each way, and so many looks a dot, each from where the last one led. */
const TRIAL = { side: 256, looks: 256 };
/** The slowest graphics card there is has it in some six milliseconds; a processor that stands in for one takes fifty and more. */
const CARD = 16;
const NO_CARD = 45;

/**
 * Whether there is a graphics card behind the page, told in a few milliseconds by such a picture, before anything of the room is made. Null: the
 * picture does not tell, and the room itself has to be timed.
 */
export function hasCard(renderer: THREE.WebGLRenderer): boolean | null {
  const from = new THREE.DataTexture(Uint8Array.from({ length: 1024 }, (_, i) => (i * 167 + 13 * (i >> 5)) % 251), 16, 16);
  from.wrapS = from.wrapT = THREE.RepeatWrapping;
  from.minFilter = from.magFilter = THREE.LinearFilter;
  from.needsUpdate = true;
  const into = new THREE.WebGLRenderTarget(TRIAL.side, TRIAL.side, { depthBuffer: false });
  const paint = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: "in vec3 position; out vec2 at; void main() { at = position.xy; gl_Position = vec4(position, 1.0); }",
    fragmentShader: `precision highp float; uniform sampler2D uFrom; in vec2 at; out vec4 seen;
      void main() { seen = vec4(at, 0.3, 0.7); for (int i = 0; i < ${TRIAL.looks}; i++) seen = fract(1.7 * seen.yzwx + texture(uFrom, seen.xy)); }`,
    uniforms: { uFrom: { value: from } },
    depthTest: false,
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), paint);
  sheet.frustumCulled = false;
  const eye = new THREE.Camera();
  const took = quickestOf(renderer, () => {
    renderer.setRenderTarget(into);
    renderer.render(sheet, eye);
  }, CARD);
  renderer.setRenderTarget(null);
  for (const thing of [from, into, paint, sheet.geometry]) thing.dispose();
  return took <= CARD ? true : took >= NO_CARD ? false : null;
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
