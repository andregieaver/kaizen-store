// The garden behind the photoreal room's windows (D1080). It is the same living garden the ordinary look has (`garden.ts`), drawn through the
// windows' panes into the layer that lies under the room's own picture (`Outside` in `photo.ts`), in the look's measure of light: by day two to
// three stops brighter than the room, as in a photograph taken for the room, and in the evening the dusk with its lamps.

import * as THREE from "three";

import type { Garden } from "./garden";
import type { Piece } from "./light-map";
import type { MoodKey, Triple } from "./options";
import type { Outside } from "./photo";

/** What the garden's own measure of light, in which white stone in the sun is just short of 1, comes to in this look's; and how much of it a pane lets through. */
const LIT: Record<MoodKey, number> = { daylight: 6.4, evening: 0.34, spotlight: 0.26 };
/** Two sheets of glass keep a little of what passes, red most: seen through them everything is a touch greener. */
const THROUGH: Triple = [0.8, 0.84, 0.815];
export const gardenLit = (mood: MoodKey): Triple => THROUGH.map((v) => v * LIT[mood]) as Triple;

const VERTEX = /* glsl */ `
in vec3 position;
uniform mat4 projectionMatrix, viewMatrix;
out vec3 vPlace;
void main() { vPlace = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
/** Laid over the garden as it was drawn: it makes it as bright as this look has it, and takes off what the glass mirrors away at that angle. */
const FRAGMENT = /* glsl */ `
precision highp float;
in vec3 vPlace;
out vec4 outColor;
uniform vec3 uEye, uLit, uWay;
void main() {
  float c = abs(dot(normalize(vPlace - uEye), uWay));
  outColor = vec4(uLit * (1.0 - 0.92 * pow(1.0 - c, 5.0)), 1.0);
}`;

interface Pane { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>; box: THREE.Box3; n: THREE.Vector3; at: THREE.Vector3 }

export function photoGarden(renderer: THREE.WebGLRenderer, garden: () => Garden | null, eye: THREE.IUniform<THREE.Vector3>) {
  const lit = { value: new THREE.Vector3() };
  const scene = new THREE.Scene();
  const panes: Pane[] = [];
  const seenFrom = new THREE.Matrix4();
  const inView = new THREE.Frustum();
  const size = new THREE.Vector4();
  const corner = new THREE.Vector4();
  const clear = () => {
    for (const { mesh } of panes.splice(0)) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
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
    moves: () => true,
    draw(camera, target) {
      const made = garden();
      if (!made) return;
      const { x, y, z: w, w: h } = stretch(camera, target);
      if (w < 1 || h < 1) return;
      const { far } = camera;
      const shown = made.group.visible;
      camera.far = 480;
      camera.updateProjectionMatrix();
      made.group.visible = true;
      made.follow(camera);
      made.shadows();
      // The pool mirrors the garden's own picture of itself: this look has no other for it.
      made.mirror(null);
      renderer.setRenderTarget(target);
      target.scissorTest = true;
      target.scissor.set(x, y, w, h);
      renderer.setRenderTarget(target);
      renderer.render(made.group as unknown as THREE.Scene, camera);
      renderer.render(scene, camera);
      target.scissorTest = false;
      target.scissor.set(0, 0, target.width, target.height);
      made.group.visible = shown;
      camera.far = far;
      camera.updateProjectionMatrix();
      renderer.setRenderTarget(target);
      // What is drawn after it, the sky over the roof's glass, asks nothing of how far the garden is.
      renderer.clearDepth();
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
        const material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { uEye: eye, uLit: lit, uWay: { value: n } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, side: THREE.DoubleSide });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.matrixAutoUpdate = false;
        mesh.frustumCulled = false;
        scene.add(mesh);
        panes.push({ mesh, box: geometry.boundingBox!.expandByScalar(0.001), n, at: new THREE.Vector3(...o) });
      }
    },
    glazed: () => panes.length > 0,
    dispose: clear,
  };
}
