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

export function roofSky(renderer: THREE.WebGLRenderer, shared: Record<"uEye" | "uSkyLit" | "uAfter" | "uSunLit" | "uSunWay" | "uHaze" | "uUsual", THREE.IUniform>) {
  const uniforms = { ...shared, uBare: { value: 1 }, uClouds: { value: null as THREE.Texture | null }, uDrift: { value: new THREE.Vector4() }, uAge: { value: 0 } };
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

  /** Where the clouds are by the clock, told to whatever draws them: the panes themselves, and a mirror under them. */
  function drift(clock: number, to: Record<"uDrift" | "uAge", THREE.IUniform>) {
    const { low, high } = WINDS;
    // Counted here, where a day's seconds are still exact, and as far as the shader needs them.
    const gone = (way: number) => (way * clock) / S.CLOUD_TILE;
    (to.uDrift.value as THREE.Vector4).set(gone(low[0]), gone(low[1]), gone(high[0]) / S.HIGH_TILE, gone(high[1]) / S.HIGH_TILE);
    to.uAge.value = clock / LIFE;
  }

  const outside: Outside = {
    fine: false,
    seen(camera) {
      looks(camera);
      for (const { mesh, box } of panes) mesh.visible = inView.intersectsBox(box);
      return panes.some(({ mesh }) => mesh.visible);
    },
    moves: () => uniforms.uClouds.value !== null,
    draw(camera, _target, clock) {
      drift(clock, uniforms);
      renderer.render(scene, camera);
    },
  };

  return {
    material,
    uniforms,
    outside,
    drift,
    /** The room's roof has these panes now: the flat piece each opening's glass is, and how long the panes are that bars part it into. */
    glaze(pieces: readonly Piece[], long: (x: number, z: number) => number) {
      clear();
      for (const { o, u, v } of pieces) {
        const place = new Float32Array([[0, 0], [1, 0], [0, 1], [1, 1]].flatMap(([s, t]) => [0, 1, 2].map((k) => o[k] + u[k] * s + v[k] * t)));
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(place, 3));
        const middle = [0, 1, 2].map((k) => o[k] + (u[k] + v[k]) / 2);
        const half = [Math.abs(u[0] + v[0]) / 2, Math.abs(u[2] + v[2]) / 2, long(middle[0], middle[2])];
        geometry.setAttribute("aside", new THREE.BufferAttribute(new Float32Array([0, 1, 2, 3].flatMap((i) => [place[i * 3] - middle[0], place[i * 3 + 2] - middle[2]])), 2));
        geometry.setAttribute("half_", new THREE.BufferAttribute(new Float32Array([0, 1, 2, 3].flatMap(() => half)), 3));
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
