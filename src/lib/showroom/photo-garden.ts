// The garden behind the photoreal room's windows (D1080). It is the same living garden the ordinary look has (`garden.ts`), drawn through the
// windows' panes into the layer that lies under the room's own picture (`Outside` in `photo.ts`), in the look's measure of light: by day two to
// three stops brighter than the room, as in a photograph taken for the room, and in the evening the dusk with its lamps.

import * as THREE from "three";

import { waysFrom } from "./glsl/dull";
import { OUTDOORS } from "./glsl/windows";
import type { Piece } from "./light-map";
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
/**
 * How the camera has the garden by day. soft: how far a point of it is spread, as a share of the picture's width, by a lens that is set on the
 * works. air: what the light in the air lays over it for each metre, on top of the garden's own: beside leaves in the shade even a little is
 * much, and so the trees at the far end are paler than the box by the glass. leaf: the garden's leaves are drawn some thirty centimetres
 * wide; seen so far off they are broken up into leaves of their true size, by so many metres where the trees stand (`trees`), `grain` metres
 * apart, and no two of those are lit alike (`tell`).
 */
export const LENS = { soft: 0.002, air: 0.0005, leaf: 0.13, grain: 0.1, tell: 0.5, trees: 26 };
/** How far aside, as an angle, a mirror's plates show the garden at most: they lean, wave and fall away at their edges (`glsl/mirror.ts`). */
const ASIDE = 0.006;

const VERTEX = /* glsl */ `
in vec3 position;
out vec3 vPlace;
#ifdef IN_MIRROR
uniform vec3 uFromEye;
uniform mat3 uWays;                  // from a place in the picture to the way it is looked at
void main() { vPlace = uFromEye + uWays * vec3(position.xy, 1.0); gl_Position = vec4(position.xy, 0.0, 1.0); }
#else
uniform mat4 projectionMatrix, viewMatrix;
void main() { vPlace = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }
#endif`;
/**
 * What a pane shows: the garden as it was drawn, as bright as this look has it. What the glass mirrors away the garden has taken off itself. For
 * a mirror (IN_MIRROR) it is all of a picture, and its light is left as it is: the room's own shader sees to that.
 */
const FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec3 vPlace;
out vec4 outColor;
uniform sampler2D uFrom;
uniform vec4 uLit;
uniform vec2 uStep, uSees;           // a dot of the picture, and how much of it something takes that is as large as it is far off
uniform vec2 uPart;                  // and how much of uFrom that picture is
uniform vec3 uFromEye;
${OUTDOORS}
vec3 three(vec2 p) {
  vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yxz + 33.33);
  return fract((q.xxy + q.yzz) * q.zyx);
}
// Three even noises at once, from -0.5 to 0.5; none where a dot is as wide as their grain.
vec3 grains(vec2 p, float wide) {
  float k = 1.0 - smoothstep(0.5, 1.0, wide);
  if (k <= 0.0) return vec3(0.0);
  vec2 i = floor(p), v = p - i;
  v *= v * (3.0 - 2.0 * v);
  return k * (mix(mix(three(i), three(i + vec2(1.0, 0.0)), v.x), mix(three(i + vec2(0.0, 1.0)), three(i + 1.0), v.x), v.y) - 0.5);
}
// Leaves are what is green, or as yellow and red as an autumn's; not stone, water, sky, bark or snow.
float leafy(vec2 at) {
  vec3 c = texture(uFrom, at * uPart).rgb;
  float most = max(max(c.r, c.g), 1e-4);
  return smoothstep(0.2, 0.4, 1.0 - c.b / most - 0.3 * smoothstep(0.0, 0.1, (c.r - c.g) / most));
}
void main() {
  vec2 at = gl_FragCoord.xy * uStep, off = max(0.8, ${LENS.soft.toFixed(4)} / uStep.x) * uStep;
  float lit = 1.0;
  if (uLit.w > 0.0) {
    // Where this dot looks among the trees: they stand round the house.
    vec3 d = vPlace - uFromEye;
    float a = dot(d.xz, d.xz), b = dot(uFromEye.xz, d.xz), t = (sqrt(max(0.0, b * b - a * (dot(uFromEye.xz, uFromEye.xz) - ${(LENS.trees ** 2).toFixed(1)}))) - b) / max(a, 1e-6);
    vec3 there = uFromEye + d * t;
    vec2 q = vec2(atan(there.z, there.x) * ${LENS.trees.toFixed(1)}, there.y) / ${LENS.grain.toFixed(2)};
    float dot_ = length(d) * t * uStep.y / uSees.y / ${LENS.grain.toFixed(2)};
    // What lies just beside leaves is broken up with them: the sky between two of them has no smooth outline.
    vec2 by = ${(LENS.leaf / LENS.trees / 2).toFixed(5)} * uSees;
    float leaf = leafy(at);
    for (int i = 0; i < 4; i++) leaf = max(leaf, leafy(at + by * vec2(i < 2 ? 1.0 : -1.0, i % 2 == 0 ? 1.0 : -1.0)));
    if (leaf > 0.0) {
      vec3 n = grains(q, dot_) + 0.5 * grains(q * 2.1 + 17.0, dot_ * 2.1);
      at += leaf * n.xy * ${(LENS.leaf / LENS.trees).toFixed(5)} * uSees;
      lit += leaf * ${LENS.tell.toFixed(2)} * n.z;
    }
  }
  vec3 c = vec3(0.0);
  for (int i = 0; i < 13; i++) { float turn = 0.3 + float(i) * 2.399963; c += texture(uFrom, (at + off * sqrt((float(i) + 0.5) / 13.0) * vec2(cos(turn), sin(turn))) * uPart).rgb; }
#ifdef IN_MIRROR
  outColor = vec4(c / 13.0 * lit, 1.0);
#else
  outColor = vec4(outdoors(c / 13.0 * lit, uLit), 1.0);
#endif
}`;

interface Pane { mesh: THREE.Mesh; box: THREE.Box3; n: THREE.Vector3; at: THREE.Vector3 }
interface Dots { width: number; height: number }

/** `edges`: with how many looks at each dot the garden is drawn, for a picture of so many dots; `fine`: how its picture for a mirror is kept (`photo-plan.ts`). */
export function photoGarden(renderer: THREE.WebGLRenderer, { made: garden, lively, edges, fine }: Pick<GardenSeen, "made" | "lively"> & { edges: (dots: number) => number; fine: boolean }) {
  const lit = { value: new THREE.Vector4() };
  const uniforms = { uLit: lit, uFrom: { value: null as THREE.Texture | null }, uStep: { value: new THREE.Vector2() }, uSees: { value: new THREE.Vector2() }, uPart: { value: new THREE.Vector2(1, 1) }, uFromEye: { value: new THREE.Vector3() }, uWays: { value: new THREE.Matrix3() } };
  const material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  let own: THREE.WebGLRenderTarget | null = null;
  /** The garden's picture of its own, as large as the one its panes are drawn into. It is all edges, which are smoothed here. */
  function ownFor({ width, height }: Dots): THREE.WebGLRenderTarget {
    const samples = edges(width * height);
    if (own && own.width === width && own.height === height && own.samples === samples) return own;
    own?.dispose();
    own = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples, resolveDepthBuffer: false });
    uniforms.uFrom.value = own.texture;
    return own;
  }
  /** Draws the garden into that picture as an eye sees it, so much of it as `x`, `y`, `wide` and `high` say, in the first `dots` of it; and sets out what is drawn from it next. */
  function drawInto(mine: THREE.WebGLRenderTarget, eye: THREE.PerspectiveCamera, { width, height }: Dots, x: number, y: number, wide: number, high: number) {
    // There is one sun: the roof's patches of it and the garden's shadows go the same way.
    garden()!.sun(SUN_WAY);
    mine.viewport.set(0, 0, width, height);
    mine.scissor.set(x, y, wide, high);
    mine.scissorTest = true;
    renderer.setRenderTarget(mine);
    renderer.clear();
    garden()!.drawn(eye, lit.value.w > 0 ? LENS.air : 0);
    uniforms.uStep.value.set(1 / width, 1 / height);
    uniforms.uPart.value.set(width / mine.width, height / mine.height);
    uniforms.uSees.value.set(eye.projectionMatrix.elements[0] / 2, eye.projectionMatrix.elements[5] / 2);
    uniforms.uFromEye.value.setFromMatrixPosition(eye.matrixWorld);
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
  let flat: { all: THREE.Mesh<THREE.PlaneGeometry, THREE.RawShaderMaterial>; camera: THREE.Camera } | null = null;
  /** All of a picture for a mirror, as a pane would show it. */
  function flatly() {
    const all = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, defines: { IN_MIRROR: 1 }, depthTest: false, depthWrite: false }));
    all.frustumCulled = false;
    return { all, camera: new THREE.Camera() };
  }

  const outside: Outside = {
    fine: true,
    seen: (camera) => garden() !== null && looksOut(camera),
    moves: () => lively() || garden()?.fading() === true,
    draw(camera, target) {
      if (!garden()) return;
      const { x, y, z: w, w: h } = stretch(camera, target);
      if (w < 1 || h < 1) return;
      drawInto(ownFor(target), camera, target, x, y, w, h);
      renderer.setRenderTarget(target);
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
      if (!garden() || share <= 0) return;
      const dots = { width: Math.ceil(now.width * share), height: Math.ceil(now.height * share) };
      const clears = renderer.autoClear;
      renderer.autoClear = false;
      high.forEach((at, i) => {
        if (at === null) return;
        behindMirror(camera, at, i === 0 ? 1 : -1, behind, placed);
        if (!looksOut(behind)) return;
        const line = Math.round((Math.min(Math.max(horizonOf(behind), -1), 1) * 0.5 + 0.5) * dots.height);
        const { x, y, z: w, w: h } = stretch(behind, dots, 4 + Math.ceil((ASIDE * dots.height * camera.projectionMatrix.elements[5]) / 2));
        const [foot, top] = i === 0 ? [Math.max(y, line), y + h] : [y, Math.min(y + h, line)];
        if (w < 1 || top - foot < 1) return;
        if (!held || held.width !== page.width || held.height !== page.height) {
          held?.dispose();
          held = new THREE.WebGLRenderTarget(page.width, page.height, { ...(fine ? { type: THREE.HalfFloatType } : { colorSpace: THREE.SRGBColorSpace }), depthBuffer: false });
          held.scissorTest = true;
          mirrored.uGardenIn.value = held.texture;
        }
        // The window's own picture is lent for it, and is drawn anew after this one: the edges are smoothed there.
        drawInto(ownFor(now), behind, dots, x, foot, w, top - foot);
        uniforms.uWays.value.fromArray(waysFrom(behind.projectionMatrix.elements, behind.matrixWorld.elements)).transpose();
        flat ??= flatly();
        held.viewport.set(0, 0, dots.width, dots.height);
        held.scissor.set(x, foot, w, top - foot);
        renderer.setRenderTarget(held);
        renderer.render(flat.all, flat.camera);
        const [a, b] = [dots.width / held.width, dots.height / held.height];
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
      flat?.all.geometry.dispose();
      flat?.all.material.dispose();
    },
  };
}
