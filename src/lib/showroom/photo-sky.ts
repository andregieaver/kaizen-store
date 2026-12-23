// The sky over the roof's glass as the photoreal look has it (D1080): drawn by itself through every pane that is in the picture, and laid
// under the room's own picture (`photo.ts`), so its clouds go on drifting while the room stands still. `glsl/sky.ts` holds its shader.

import * as THREE from "three";

import type { Piece } from "./light-map";
import type { Outside } from "./photo";
import * as S from "./glsl/sky";

interface RoofGlass { mesh: THREE.Mesh; box: THREE.Box3 }

export function roofSky(renderer: THREE.WebGLRenderer, shared: Record<"uEye" | "uSky" | "uSkyLow" | "uSkyLit" | "uHaze", THREE.IUniform>) {
  const uniforms = { ...shared };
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
    moves: () => false,
    draw(camera) {
      renderer.render(scene, camera);
    },
  };

  return {
    material,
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
