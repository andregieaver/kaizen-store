// The garden behind the photoreal room's windows (D1080). It is the same living garden the ordinary look has (`garden.ts`), drawn through the
// windows' panes into the layer that lies under the room's own picture (`Outside` in `photo.ts`), in the look's measure of light: by day two to
// three stops brighter than the room, as in a photograph taken for the room, and in the evening the dusk with its lamps.

import * as THREE from "three";

import type { Piece } from "./light-map";
import type { MoodKey, Triple } from "./options";
import type { GardenSeen, Outside } from "./photo";
import { SUN_WAY } from "./photo-look";

/** What the garden's own measure of light, in which white stone in the sun is just short of 1, comes to in this look's: by day it is the tracer's sun on white, in the evening by eye. */
const LIT: Record<MoodKey, number> = { daylight: 6.2, evening: 0.4, spotlight: 0.3 };
/** Two sheets of glass keep a little of what passes, red most: seen through them everything is a touch greener. A tenth is off already (`GARDEN_GLASS`). */
const THROUGH: Triple = [0.88, 0.93, 0.9];
export const gardenLit = (mood: MoodKey): Triple => THROUGH.map((v) => v * LIT[mood]) as Triple;

const VERTEX = /* glsl */ `
in vec3 position;
uniform mat4 projectionMatrix, viewMatrix;
void main() { gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
/** Laid over the garden as it was drawn: it makes it as bright as this look has it. What the glass mirrors away at each angle the garden has taken off itself. */
const FRAGMENT = /* glsl */ `
precision highp float;
out vec4 outColor;
uniform vec3 uLit;
void main() { outColor = vec4(uLit, 1.0); }`;

interface Pane { mesh: THREE.Mesh; box: THREE.Box3; n: THREE.Vector3; at: THREE.Vector3 }

export function photoGarden(renderer: THREE.WebGLRenderer, { made: garden, lively }: Pick<GardenSeen, "made" | "lively">) {
  const lit = { value: new THREE.Vector3() };
  const material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { uLit: lit }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, side: THREE.DoubleSide });
  const scene = new THREE.Scene();
  const panes: Pane[] = [];
  const seenFrom = new THREE.Matrix4();
  const inView = new THREE.Frustum();
  const size = new THREE.Vector4();
  const corner = new THREE.Vector4();
  const clear = () => {
    for (const { mesh } of panes.splice(0)) mesh.geometry.dispose();
    scene.clear();
  };

  /** The stretch of the picture the panes in view take, in dots: the garden need not be drawn outside it. */
  function stretch(camera: THREE.PerspectiveCamera, target: THREE.WebGLRenderTarget): THREE.Vector4 {
    let [x0, y0, x1, y1] = [1, 1, -1, -1];
    seenFrom.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    for (const { mesh } of panes) {
      if (!mesh.visible) continue;
      const place = mesh.geometry.getAttribute("position");
      for (let i = 0; i < place.count; i += 1) {
        corner.set(place.getX(i), place.getY(i), place.getZ(i), 1).applyMatrix4(seenFrom);
        // A corner behind the eye may lie anywhere: then all of the picture is taken.
        if (corner.w < 0.05) return size.set(0, 0, target.width, target.height);
        [x0, x1] = [Math.min(x0, corner.x / corner.w), Math.max(x1, corner.x / corner.w)];
        [y0, y1] = [Math.min(y0, corner.y / corner.w), Math.max(y1, corner.y / corner.w)];
      }
    }
    const dot = (v: number, whole: number) => Math.min(whole, Math.max(0, (v * 0.5 + 0.5) * whole));
    const [a, b] = [Math.floor(dot(x0, target.width)), Math.floor(dot(y0, target.height))];
    return size.set(a, b, Math.ceil(dot(x1, target.width)) - a, Math.ceil(dot(y1, target.height)) - b);
  }

  const outside: Outside = {
    fine: true,
    seen(camera) {
      if (!garden()) return false;
      const at = camera.matrixWorld.elements;
      inView.setFromProjectionMatrix(seenFrom.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const { mesh, box, n, at: o } of panes) mesh.visible = inView.intersectsBox(box) && n.x * (at[12] - o.x) + n.z * (at[14] - o.z) > 0;
      return panes.some(({ mesh }) => mesh.visible);
    },
    moves: () => lively() || garden()?.fading() === true,
    draw(camera, target) {
      const made = garden();
      if (!made) return;
      const { x, y, z: w, w: h } = stretch(camera, target);
      if (w < 1 || h < 1) return;
      // There is one sun: the roof's patches of it and the garden's shadows go the same way.
      made.sun(SUN_WAY);
      target.scissor.set(x, y, w, h);
      target.scissorTest = true;
      renderer.setRenderTarget(target);
      made.drawn(camera);
      renderer.render(scene, camera);
      target.scissorTest = false;
      target.scissor.set(0, 0, target.width, target.height);
      renderer.setRenderTarget(target);
    },
  };

  return {
    outside,
    /** The garden's light in this look, as the glass lets it through. */
    lit,
    light(mood: MoodKey) {
      lit.value.set(...gardenLit(mood));
    },
    /** The room's windows have these panes now. */
    glaze(pieces: readonly Piece[]) {
      clear();
      for (const { o, u, v } of pieces) {
        const place = new Float32Array([[0, 0], [1, 0], [0, 1], [1, 1]].flatMap(([s, t]) => [0, 1, 2].map((k) => o[k] + u[k] * s + v[k] * t)));
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(place, 3));
        geometry.setIndex([0, 1, 3, 0, 3, 2]);
        geometry.computeBoundingBox();
        const n = new THREE.Vector3(...u).cross(new THREE.Vector3(...v)).normalize();
        const mesh = new THREE.Mesh(geometry, material);
        mesh.matrixAutoUpdate = false;
        mesh.frustumCulled = false;
        scene.add(mesh);
        panes.push({ mesh, box: geometry.boundingBox!.expandByScalar(0.001), n, at: new THREE.Vector3(...o) });
      }
    },
    dispose() {
      clear();
      material.dispose();
    },
  };
}
