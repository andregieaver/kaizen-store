// The garden behind the photoreal room's windows (D1080). It is the same living garden the ordinary look has (`garden.ts`), drawn through the
// windows' panes into the layer that lies under the room's own picture (`Outside` in `photo.ts`), in the look's measure of light: by day two to
// three stops brighter than the room, as in a photograph taken for the room, and in the evening the dusk with its lamps.

import * as THREE from "three";

import type { Piece } from "./light-map";
import { FLAT_VERTEX } from "./glsl/film";
import { OUTDOORS } from "./glsl/windows";
import { behindMirror, horizonOf } from "./mirrored-eye";
import type { MoodKey } from "./options";
import type { GardenSeen, Outside } from "./photo";
import { SUN_WAY } from "./photo-look";

/**
 * What the garden's own measure of light, in which white stone in the sun is just short of 1, comes to in this look's, and how much light lies
 * over all of it. By day a camera set for works on a wall has a sunlit terrace two or three stops too bright: stone and sky burn out, and lawn
 * and leaves are pale, with little between their lights and their shadows. In the evening it is by eye.
 */
const LIT: Record<MoodKey, readonly [number, number, number, number]> = { daylight: [14.6, 14.2, 13.2, 0.18], evening: [0.4, 0.4, 0.4, 0], spotlight: [0.3, 0.3, 0.3, 0] };
/** Two sheets of glass keep a little of what passes, red most: seen through them everything is a touch greener. A tenth is off already (`GARDEN_GLASS`). */
const THROUGH = [0.88, 0.93, 0.9, 1] as const;
export const gardenLit = (mood: MoodKey) => LIT[mood].map((v, i) => v * THROUGH[i]) as [number, number, number, number];

const VERTEX = /* glsl */ `
in vec3 position;
uniform mat4 projectionMatrix, viewMatrix;
void main() { gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
/** So wide a lens, set on the works in a room some metres deep, has what lies far outside a hair out of focus: this share of the picture's width. */
const SOFT = 0.0014;
/** How far aside, as an angle, a mirror's plates show the garden at most: they lean, wave and fall away at their edges (`glsl/mirror.ts`). */
const ASIDE = 0.006;
/**
 * What a pane shows: the garden as it was drawn, a hair out of focus and as bright as this look has it. What the glass mirrors away the garden
 * has taken off itself. For a mirror (IN_MIRROR) its light is left as it is: the room's own shader sees to that.
 */
const FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
out vec4 outColor;
uniform sampler2D uFrom;
uniform vec4 uLit;
uniform vec2 uStep;
uniform float uSoft;                 // in dots
${OUTDOORS}
void main() {
  vec2 at = gl_FragCoord.xy * uStep, off = uSoft * uStep;
  vec3 c = texture(uFrom, at).rgb;
  for (int i = 0; i < 8; i++) { float turn = 0.3 + float(i) * 0.7853982; c += texture(uFrom, at + off * (i % 2 == 0 ? 1.0 : 0.55) * vec2(cos(turn), sin(turn))).rgb; }
#ifdef IN_MIRROR
  outColor = vec4(c / 9.0, 1.0);
#else
  outColor = vec4(outdoors(c / 9.0, uLit), 1.0);
#endif
}`;

interface Pane { mesh: THREE.Mesh; box: THREE.Box3; n: THREE.Vector3; at: THREE.Vector3 }
interface Dots { width: number; height: number }

/** `edges`: with how many looks at each dot the garden is drawn, for a picture of so many dots; `fine`: how its picture for a mirror is kept (`photo-plan.ts`). */
export function photoGarden(renderer: THREE.WebGLRenderer, { made: garden, lively, edges, fine }: Pick<GardenSeen, "made" | "lively"> & { edges: (dots: number) => number; fine: boolean }) {
  const lit = { value: new THREE.Vector4() };
  const uniforms = { uLit: lit, uFrom: { value: null as THREE.Texture | null }, uStep: { value: new THREE.Vector2() }, uSoft: { value: 1 } };
  const material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  const softened = (width: number) => (uniforms.uSoft.value = Math.max(0.8, SOFT * width));
  let own: THREE.WebGLRenderTarget | null = null;
  /** The garden's picture of its own, as large as the one its panes are drawn into. It is all edges, which are smoothed here. */
  function ownFor({ width, height }: Dots): THREE.WebGLRenderTarget {
    const samples = edges(width * height);
    if (own && own.width === width && own.height === height && own.samples === samples) return own;
    own?.dispose();
    own = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples, resolveDepthBuffer: false });
    uniforms.uFrom.value = own.texture;
    uniforms.uStep.value.set(1 / width, 1 / height);
    return own;
  }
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
  function stretch(camera: THREE.PerspectiveCamera, target: Dots, more = 4): THREE.Vector4 {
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
    // A few dots more on every side: the soft picture in a pane takes from beside it.
    const dot = (v: number, whole: number, on: number) => Math.min(whole, Math.max(0, Math.round((v * 0.5 + 0.5) * whole) + on));
    const [a, b] = [dot(x0, target.width, -more), dot(y0, target.height, -more)];
    return size.set(a, b, dot(x1, target.width, more) - a, dot(y1, target.height, more) - b);
  }
  /** Which panes this eye sees, and whether it sees any. */
  function looksOut(camera: THREE.PerspectiveCamera): boolean {
    const at = camera.matrixWorld.elements;
    inView.setFromProjectionMatrix(seenFrom.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const { mesh, box, n, at: o } of panes) mesh.visible = inView.intersectsBox(box) && n.x * (at[12] - o.x) + n.z * (at[14] - o.z) > 0;
    return panes.some(({ mesh }) => mesh.visible);
  }

  // The garden as the mirror floor shows it, and in the other part of the same picture as the mirror ceiling does: what the floor shows lies over
  // the horizon for the eye behind it, and what the ceiling shows under it. Upside down, as those eyes see it.
  const mirrored = { uGardenIn: { value: null as THREE.Texture | null }, uGardenSees: { value: [new THREE.Matrix4(), new THREE.Matrix4()] }, uGardenEnd: { value: new THREE.Vector2() } };
  const behind = new THREE.PerspectiveCamera();
  const placed = new THREE.Matrix4();
  let held: THREE.WebGLRenderTarget | null = null;
  let flat: { scene: THREE.Scene; camera: THREE.Camera; material: THREE.RawShaderMaterial; geometry: THREE.BufferGeometry } | null = null;
  function flatly() {
    if (flat) return flat;
    const softly = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FLAT_VERTEX, fragmentShader: FRAGMENT, uniforms, defines: { IN_MIRROR: 1 }, depthTest: false, depthWrite: false });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), softly);
    plane.frustumCulled = false;
    flat = { scene: new THREE.Scene().add(plane), camera: new THREE.Camera(), material: softly, geometry: plane.geometry };
    return flat;
  }

  const outside: Outside = {
    fine: true,
    seen: (camera) => garden() !== null && looksOut(camera),
    moves: () => lively() || garden()?.fading() === true,
    draw(camera, target) {
      const made = garden();
      if (!made) return;
      const { x, y, z: w, w: h } = stretch(camera, target);
      if (w < 1 || h < 1) return;
      // There is one sun: the roof's patches of it and the garden's shadows go the same way.
      made.sun(SUN_WAY);
      const mine = ownFor(target);
      mine.scissor.set(x, y, w, h);
      mine.scissorTest = true;
      renderer.setRenderTarget(mine);
      renderer.clear();
      made.drawn(camera);
      renderer.setRenderTarget(target);
      softened(target.width);
      renderer.render(scene, camera);
    },
  };

  return {
    outside,
    /** The garden by way of the room's flat mirrors, for the room's shader (`gardenSeen` in `glsl/mirror.ts`). */
    mirrored,
    /**
     * Draws the garden for the mirrors a picture of the room is about to show. `high`: how high the mirror floor and the mirror ceiling lie, null for
     * one that is none. `page`: the dots of the finest such picture, `now`: those the window's garden has this time, `share`: how many of those each
     * way this one has; 0: none, and the mirrors show the garden's picture of itself, which is coarser and taken from one place.
     */
    mirror(camera: THREE.PerspectiveCamera, high: readonly [number | null, number | null], page: Dots, now: Dots, share: number) {
      mirrored.uGardenEnd.value.set(0, 0);
      const made = garden();
      if (!made || share <= 0) return;
      const [w, h] = [Math.ceil(now.width * share), Math.ceil(now.height * share)];
      const clears = renderer.autoClear;
      renderer.autoClear = false;
      high.forEach((at, i) => {
        if (at === null) return;
        behindMirror(camera, at, i === 0 ? 1 : -1, behind, placed);
        if (!looksOut(behind)) return;
        const line = Math.round((Math.min(Math.max(horizonOf(behind), -1), 1) * 0.5 + 0.5) * h);
        const { x, y, z: wide, w: tall } = stretch(behind, { width: w, height: h }, 4 + Math.ceil((ASIDE * h * camera.projectionMatrix.elements[5]) / 2));
        const [foot, top] = i === 0 ? [Math.max(y, line), y + tall] : [y, Math.min(y + tall, line)];
        if (wide < 1 || top - foot < 1) return;
        if (!held || held.width !== page.width || held.height !== page.height) {
          held?.dispose();
          held = new THREE.WebGLRenderTarget(page.width, page.height, { ...(fine ? { type: THREE.HalfFloatType } : { colorSpace: THREE.SRGBColorSpace }), depthBuffer: false });
          mirrored.uGardenIn.value = held.texture;
        }
        // The window's own picture is lent for it, which is drawn anew after this one: the edges are smoothed there.
        const mine = ownFor(now);
        for (const target of [mine, held]) {
          target.viewport.set(0, 0, w, h);
          target.scissor.set(x, foot, wide, top - foot);
          target.scissorTest = true;
        }
        made.sun(SUN_WAY);
        renderer.setRenderTarget(mine);
        renderer.clear();
        made.drawn(behind);
        const { scene: sheet, camera: before } = flatly();
        softened(w);
        renderer.setRenderTarget(held);
        renderer.render(sheet, before);
        mine.viewport.set(0, 0, mine.width, mine.height);
        const [a, b] = [w / held.width, h / held.height];
        mirrored.uGardenSees.value[i].set(0.5 * a, 0, 0, 0.5 * a, 0, 0.5 * b, 0, 0.5 * b, 0, 0, 1, 0, 0, 0, 0, 1).multiply(placed);
        mirrored.uGardenEnd.value.set(a - 0.5 / held.width, b - 0.5 / held.height);
      });
      renderer.autoClear = clears;
    },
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
      own?.dispose();
      held?.dispose();
      flat?.material.dispose();
      flat?.geometry.dispose();
    },
  };
}
