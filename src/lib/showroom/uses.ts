// The first use of each program of the photoreal look (D1080). Only then does the graphics card make its own code of it, and nothing new is shown meanwhile: on a Mac for a second, when the
// look came on with all of its programs at once. So each is used by itself before the look needs it, for a single dot.

import * as THREE from "three";

import { FELL } from "./fallen";
import { fence } from "./programs";
import type { Maker } from "./programs";
import { PACKED } from "./quarters";

/** Milliseconds for the page between the first uses of two programs, which is one picture; for how long the visitor has to have stood still before one; and how long one waits for that. */
const TURN = 16;
const STANDS = 150;
const WAITS = 1200;

const later = (time: number) => new Promise((go) => setTimeout(go, time));

export interface Uses {
  /** Whether nobody sees the room yet: then they need not be spared. */
  leads: () => boolean;
  moves: () => boolean;
  gone: () => boolean;
  /** How often each dot of a walk's picture is looked at along the edges of things. */
  edges: () => number;
}
/** `plain`: any material, to begin with. `camera`: one that shows what is laid out flat as it lies. */
export function usesOf(renderer: Maker & Pick<THREE.WebGLRenderer, "render" | "setRenderTarget">, camera: THREE.Camera, plain: THREE.Material, { leads, moves, gone, edges }: Uses) {
  let walkedAt = -Infinity; // when the visitor was last found on their way
  const triangle = new THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>(new THREE.BufferGeometry(), plain, 1);
  triangle.frustumCulled = false;
  triangle.setMatrixAt(0, new THREE.Matrix4());
  for (const [name, n] of Object.entries({ position: 3, uv: 2, normal: 3, at: 2, light: 2, disc: 3, info: 1, near: 4, size: 2, beyond: 3, askew: 3 })) triangle.geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * n), n));
  triangle.geometry.getAttribute("position").array.set([-1, -1, 0, 3, -1, 0, -1, 3, 0]);
  return {
    /** Uses one, while the visitor stands still, if they do. The code is made for one kind of picture alone: this one is as the real ones are. */
    async use(material: THREE.Material, lot: number) {
      const { DULL, NOTES, MIRRORS, FALLS } = (material as THREE.RawShaderMaterial).defines;
      const walks = edges();
      // What the room looks like from its middle has no smoothed edges (lookRound), nor has any part of a picture at rest.
      for (const samples of DULL || FALLS || lot === 2 ? [0] : lot === 0 || MIRRORS ? [walks, 0] : [walks]) {
        const since = performance.now();
        // Those of the picture at rest are for who stands: whoever walks on and on is not held up for them. And who walks is asked for: by the last picture of the walk alone, one that took long would
        // have it that they stand.
        const stands = () => {
          const at = performance.now();
          if (moves()) walkedAt = at;
          return leads() || at - walkedAt >= STANDS || (lot < 2 && at - since >= WAITS);
        };
        do await later(leads() ? 0 : TURN);
        while (!gone() && !stands());
        if (gone()) return;
        const into = new THREE.WebGLRenderTarget(1, 1, DULL || NOTES ? PACKED : FALLS ? FELL : { type: THREE.HalfFloatType, samples, depthBuffer: lot < 2 });
        triangle.material = material;
        renderer.setRenderTarget(into);
        renderer.render(triangle, camera);
        renderer.setRenderTarget(null);
        into.dispose();
        const done = fence(renderer);
        while (!done()) await later(leads() ? 0 : TURN / 2);
      }
    },
    dispose() {
      triangle.geometry.dispose();
      triangle.dispose();
    },
  };
}
