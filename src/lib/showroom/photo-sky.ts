// The sky over the roof's glass as the photoreal look has it (D1080): drawn by itself through every pane that is in the picture, and laid
// under the room's own picture (`photo.ts`), so its clouds go on drifting while the room stands still. `glsl/sky.ts` holds its shader.

import * as THREE from "three";

import type { Piece } from "./light-map";
import type { Outside } from "./photo";
import * as S from "./glsl/sky";

interface RoofGlass { mesh: THREE.Mesh; box: THREE.Box3 }

/** How fast the clouds go: the low ones and the high ones, in heights of theirs a second and the way they go (x and z). And how long a cloud lives, in seconds. */
const WINDS = { low: [0.0062, -0.0038], high: [0.0012, -0.0021] } as const;
const LIFE = 75;
const share = (v: number) => v - Math.floor(v);

export function roofSky(renderer: THREE.WebGLRenderer, shared: Record<"uEye" | "uSkyLit" | "uSunWay" | "uHaze", THREE.IUniform>) {
  const uniforms = { ...shared, uClouds: { value: null as THREE.Texture | null }, uDrift: { value: new THREE.Vector4() }, uAge: { value: 0 } };
  const material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.PANE_VERTEX, fragmentShader: S.PANE_FRAGMENT, uniforms, side: THREE.DoubleSide, depthTest: false, depthWrite: false });
  const scene = new THREE.Scene();
  const panes: RoofGlass[] = [];
  const seenFrom = new THREE.Matrix4();
  const inView = new THREE.Frustum();
  const looks = (camera: THREE.PerspectiveCamera) => inView.setFromProjectionMatrix(seenFrom.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const clear = () => {
    for (const { mesh } of panes.splice(0)) mesh.geometry.dispose();
    scene.clear();
  };

  const outside: Outside = {
    fine: false,
    seen(camera) {
      looks(camera);
      for (const { mesh, box } of panes) mesh.visible = inView.intersectsBox(box);
      return panes.some(({ mesh }) => mesh.visible);
    },
    moves: () => uniforms.uClouds.value !== null,
    draw(camera, _target, clock) {
      const { low, high } = WINDS;
      // Counted here, where a day's seconds are still exact, and as far as the shader needs them.
      const gone = (way: number) => (way * clock) / S.CLOUD_TILE;
      uniforms.uDrift.value.set(gone(low[0]), gone(low[1]), gone(high[0]) / 1.25, gone(high[1]) / 1.25);
      uniforms.uAge.value = clock / LIFE;
      renderer.render(scene, camera);
    },
  };

  return {
    material,
    uniforms,
    outside,
    /** The room's roof has these panes now: the flat piece each opening's glass is. */
    glaze(pieces: readonly Piece[]) {
      clear();
      for (const { o, u, v } of pieces) {
        const place = new Float32Array([[0, 0], [1, 0], [0, 1], [1, 1]].flatMap(([s, t]) => [0, 1, 2].map((k) => o[k] + u[k] * s + v[k] * t)));
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(place, 3));
        geometry.setIndex([0, 1, 3, 0, 3, 2]);
        geometry.computeBoundingBox();
        const mesh = new THREE.Mesh(geometry, material);
        mesh.matrixAutoUpdate = false;
        mesh.frustumCulled = false;
        scene.add(mesh);
        panes.push({ mesh, box: geometry.boundingBox! });
      }
    },
    dispose() {
      clear();
      material.dispose();
    },
  };
}
