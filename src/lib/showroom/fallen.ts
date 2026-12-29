// What falls straight on everything in the photoreal look (D1080), for whatever a ray meets: one sheet for all of a room (glsl/falls.ts). How strong the lamps are, and what of the sun the
// clouds let by, counts as it is read. So it stays as it is until something is moved, the floor becomes a mirror or night falls; then it is drawn anew, a strip with each picture.

import * as THREE from "three";

import { wordsOf } from "./photo-kinds";
import type { Kind } from "./photo-kinds";
import { FALLS_FRAGMENT, FALLS_VERTEX } from "./photo-shaders";
import { fence } from "./programs";
import type { Maker } from "./programs";

/** In so many strips: a slow device would be felt to stop over all of it, and one without a graphics card takes a second for each picture. */
export const STRIPS = 6;
/** It is as a screen's colours are, a byte for each number. */
export const FELL = { colorSpace: THREE.SRGBColorSpace, depthBuffer: false } as const;

/** `shared`: what every program of the room is told. `camera`: one that shows what is laid out flat as it lies. */
export function fallenSheet(renderer: Maker & Pick<THREE.WebGLRenderer, "autoClear" | "render" | "setRenderTarget">, shared: Record<string, THREE.IUniform>, camera: THREE.Camera) {
  // The haze about the sun is for good what it is while the sun is out: with less of the sun there is less of it to see.
  const own = { uSample: { value: new THREE.Vector2() }, uLensLit: { value: new THREE.Vector3(1, 1, 1) }, uSunLit: { value: new THREE.Vector3() }, uHazy: { value: 0.12 } };
  const pieces = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(new THREE.BufferGeometry());
  pieces.frustumCulled = false;
  let sheet: THREE.WebGLRenderTarget | null = null;
  let next = 0; // the next of its strips to draw; with the last of them it is as it should be
  let there = false; // whether it was that once
  let struck = () => true; // whether the last one is drawn
  return {
    /** The program that draws it in such a room. */
    paint: (of: Kind) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FALLS_VERTEX, fragmentShader: FALLS_FRAGMENT, uniforms: { ...shared, ...own }, defines: wordsOf(of, ["FALLS"]), depthTest: false, depthWrite: false }),
    /** Every piece of a room, in its place on the sheet: two triangles, each corner of which says which one it is, and of which piece. */
    lay(many: number, paint: THREE.Material) {
      const corners = Array.from({ length: many }, (_, i) => [0, 0, i, 1, 0, i, 1, 1, i, 0, 0, i, 1, 1, i, 0, 1, i]).flat();
      pieces.geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(corners), 3));
      pieces.material = paint;
      next = 0;
      return pieces.geometry;
    },
    /** It is as large as the sheets of light are that a tracer has drawn. */
    sized(wide: number, high: number) {
      sheet = new THREE.WebGLRenderTarget(wide, high, FELL);
      sheet.scissorTest = true;
      own.uSample.value.set(1 / wide, 1 / high);
      return sheet;
    },
    /** Whether the sun is out. */
    sun(out: boolean) {
      if (own.uSunLit.value.y !== Number(out)) next = 0;
      own.uSunLit.value.setScalar(Number(out));
    },
    /** Something is another now that casts a shadow, or throws light on. Until it is drawn anew the old one is gone by. */
    anew() {
      next = 0;
    },
    due: () => next < STRIPS,
    there: () => there,
    /** Draws some of it: the next strip once the card has the last one, or all that is left in one go. True with the last of it. */
    draw(all: boolean): boolean {
      if (!sheet || next >= STRIPS || !(all || struck())) return false;
      const until = all ? STRIPS : next + 1, [from, to] = [next, until].map((k) => Math.round((k * sheet!.height) / STRIPS));
      sheet.scissor.set(0, from, sheet.width, to - from);
      const clears = renderer.autoClear;
      renderer.autoClear = false;
      renderer.setRenderTarget(sheet);
      renderer.render(pieces, camera);
      renderer.autoClear = clears;
      struck = fence(renderer);
      next = until;
      there ||= next === STRIPS;
      return next === STRIPS;
    },
  };
}
